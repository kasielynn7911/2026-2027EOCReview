const normalize = name => String(name ?? '').normalize('NFC').trim().toLowerCase();

export function resolveAliases(roster, records, aliases) {
  if (!aliases.length) return {roster, records};
  const rosterById = new Map(roster.map(person=>[person.id, person]));
  const aliasTargets = new Map();
  for (const {alias, student, display_name:displayName} of aliases) {
    const target = student ? rosterById.get(student) : resolveDisplayName(roster, displayName);
    if (target) aliasTargets.set(normalize(alias), target);
  }
  const aliasAccounts = new Map();
  for (const person of roster) {
    const target = aliasTargets.get(normalize(person.name));
    if (target && target.id !== person.id) aliasAccounts.set(person.id, target);
  }
  return {
    roster: roster.filter(person=>!aliasAccounts.has(person.id)),
    records: records.map(record=>{
      const matchedAccount = rosterById.get(record.student);
      const target = matchedAccount ? aliasAccounts.get(matchedAccount.id) : aliasTargets.get(normalize(record.name));
      return target ? {...record, student:target.id, name:target.name} : record;
    })
  };
}

function resolveDisplayName(roster, name) {
  if (!name) return;
  const accounts = roster.filter(person=>normalize(person.name)===normalize(name));
  if (accounts.length===1) return accounts[0];
  if (!accounts.length) return {id:null, name};
}
