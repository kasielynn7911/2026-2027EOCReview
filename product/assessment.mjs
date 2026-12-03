import { createHash,randomUUID } from 'node:crypto';
import { assessments } from './assessment-bank.mjs';
import { validFirstName,shuffledOrder,cleanAnswer,roomView,studentView,teacherAttempt } from './assessment-model.mjs';

const bankId='algebra-readiness-v1';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const hash=value=>createHash('sha256').update(value).digest('hex');
function readAttempt(row){
  return row&&{...row,answers:JSON.parse(row.answers),question_order:JSON.parse(row.question_order)};
}
export function createAssessments(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS assessment_rooms (
      id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id),
      assessment TEXT NOT NULL, opened_at TEXT NOT NULL, closed_at TEXT,
      focus INTEGER NOT NULL DEFAULT 1, paused INTEGER NOT NULL DEFAULT 0
    );
    CREATE UNIQUE INDEX IF NOT EXISTS assessment_one_open_room ON assessment_rooms(class_id) WHERE closed_at IS NULL;
    CREATE TABLE IF NOT EXISTS assessment_attempts (
      id TEXT PRIMARY KEY, room_id TEXT NOT NULL REFERENCES assessment_rooms(id),
      token_hash TEXT NOT NULL, first_name TEXT NOT NULL, question_order TEXT NOT NULL,
      answers TEXT NOT NULL DEFAULT '{}', position INTEGER NOT NULL DEFAULT 0,
      frozen INTEGER NOT NULL DEFAULT 0, departures INTEGER NOT NULL DEFAULT 0, last_departure TEXT,
      joined_at TEXT NOT NULL, last_seen_at TEXT NOT NULL, submitted_at TEXT,
      UNIQUE(room_id,token_hash)
    );
  `);
  const reply=(status,data)=>({status,data});
  const deny=(message,status=400)=>reply(status,{error:message});
  const ok=data=>reply(200,data);
  function getRoom(classId,id){
    return id?db.prepare('SELECT * FROM assessment_rooms WHERE class_id=? AND id=?').get(classId,id):
      db.prepare('SELECT * FROM assessment_rooms WHERE class_id=? AND closed_at IS NULL').get(classId);
  }
  function process(body,teacher){
    const {action,room:roomId}=body||{};
    if(typeof action!=='string')return deny('Invalid request.');
    const admin=action.startsWith('teacher_');
    if(admin&&!teacher)return deny('Teacher sign-in required.',401);
    const classroom=admin?
      db.prepare('SELECT id FROM classes WHERE id=? AND teacher_id=?').get(body.classId||'',teacher.owner_id||teacher.id):
      db.prepare('SELECT id FROM classes WHERE join_token=?').get(body.classToken||'');
    if(!classroom)return deny('Class not found.',404);
    const stamp=new Date().toISOString();
    if(action==='teacher_open'){
      if(!assessments[bankId])return deny('This pilot has no server-side test bank configured.',503);
      if(getRoom(classroom.id))return deny('This class already has an open test.',409);
      const id=randomUUID();
      db.prepare('INSERT INTO assessment_rooms(id,class_id,assessment,opened_at) VALUES(?,?,?,?)').run(id,classroom.id,bankId,stamp);
      return ok({room:roomView(getRoom(classroom.id,id),assessments[bankId])});
    }
    if(action==='teacher_list'){
      const rows=db.prepare('SELECT * FROM assessment_rooms WHERE class_id=? ORDER BY opened_at DESC LIMIT 40').all(classroom.id);
      return ok({rooms:rows.map(row=>roomView(row,assessments[row.assessment]))});
    }
    if(action==='available'){
      const room=getRoom(classroom.id);
      return ok({room:room?roomView(room,assessments[room.assessment]):null});
    }
    if(!uuid.test(roomId||''))return deny('Open your class test first.');
    const room=getRoom(classroom.id,roomId);
    if(!room)return deny('Test not found for this class.',404);
    const assessment=assessments[room.assessment];
    if(admin){
      if(action==='teacher_view'){
        const list=db.prepare('SELECT * FROM assessment_attempts WHERE room_id=? ORDER BY joined_at LIMIT 150').all(room.id).map(readAttempt);
        const detail=list.find(row=>row.id===body.attempt);
        return ok({room:roomView(room,assessment),attempts:list.map(row=>teacherAttempt(assessment,row)),
          detail:detail?teacherAttempt(assessment,detail,true):null});
      }
      if(room.closed_at)return deny('This test is closed.',409);
      if(action==='teacher_close')db.prepare('UPDATE assessment_rooms SET closed_at=? WHERE id=?').run(stamp,room.id);
      else if(action==='teacher_release_all')db.prepare('UPDATE assessment_attempts SET frozen=0 WHERE room_id=? AND submitted_at IS NULL').run(room.id);
      else if(action==='teacher_pause'&&typeof body.value==='boolean')db.prepare('UPDATE assessment_rooms SET paused=? WHERE id=?').run(+body.value,room.id);
      else if(action==='teacher_focus'&&typeof body.value==='boolean')db.prepare('UPDATE assessment_rooms SET focus=? WHERE id=?').run(+body.value,room.id);
      else if(action==='teacher_freeze'&&typeof body.value==='boolean'){
        const result=db.prepare('UPDATE assessment_attempts SET frozen=? WHERE room_id=? AND id=? AND submitted_at IS NULL').run(+body.value,room.id,body.attempt||'');
        if(!result.changes)return deny('Attempt not found for this test.',404);
      }else return deny('Invalid teacher action.');
      return ok({ok:true});
    }
    if(!uuid.test(body.token||''))return deny('Sign in with your first name.');
    const key=hash(body.token);
    if(action==='join'){
      const name=typeof body.name==='string'?body.name.trim().normalize('NFC'):'';
      if(name.length>40||!validFirstName.test(name))return deny('Enter your first name only.');
      if(room.closed_at)return deny('Your teacher closed this test.',409);
      db.prepare(`INSERT INTO assessment_attempts(id,room_id,token_hash,first_name,question_order,joined_at,last_seen_at)
        VALUES(?,?,?,?,?,?,?) ON CONFLICT(room_id,token_hash) DO NOTHING`).run(randomUUID(),room.id,key,name,JSON.stringify(shuffledOrder(assessment.questions.length)),stamp,stamp);
    }
    let attempt=readAttempt(db.prepare('SELECT * FROM assessment_attempts WHERE room_id=? AND token_hash=?').get(room.id,key));
    if(!attempt)return deny('Sign in with your first name.',404);
    if(action==='join'||action==='state')return ok(studentView(room,assessment,attempt,action==='join'||body.includeQuestions===true));
    if(!['away','save','submit'].includes(action))return deny('Unknown student action.');
    if(!room.closed_at&&!attempt.submitted_at){
      if(action==='away'){
        if(!uuid.test(body.departure||''))return deny('Invalid focus event.');
        if(room.focus&&attempt.last_departure!==body.departure)
          db.prepare('UPDATE assessment_attempts SET frozen=1,departures=departures+?,last_departure=?,last_seen_at=? WHERE id=?')
            .run(attempt.frozen?0:1,body.departure,stamp,attempt.id);
      }else if(!room.paused&&!attempt.frozen){
        if(action==='submit')db.prepare('UPDATE assessment_attempts SET submitted_at=?,last_seen_at=? WHERE id=?').run(stamp,stamp,attempt.id);
        else{
          if(!Number.isInteger(body.position)||body.position<0||body.position>=attempt.question_order.length)return deny('Choose a question.');
          const response=cleanAnswer(assessment.questions[attempt.question_order[body.position]],body.response);
          if(response===false)return deny('Choose a valid answer.');
          if(response)attempt.answers[body.position]=response;
          db.prepare('UPDATE assessment_attempts SET answers=?,position=?,last_seen_at=? WHERE id=?')
            .run(JSON.stringify(attempt.answers),body.position,stamp,attempt.id);
        }
      }
      attempt=readAttempt(db.prepare('SELECT * FROM assessment_attempts WHERE id=?').get(attempt.id));
    }
    return ok(studentView(room,assessment,attempt));
  }
  // All assessment calls are synchronous and transactional on the pilot DB.
  return (body,teacher)=>{
    db.exec('BEGIN IMMEDIATE');
    try{const result=process(body,teacher);db.exec('COMMIT');return result;}
    catch(error){db.exec('ROLLBACK');throw error;}
  };
}
