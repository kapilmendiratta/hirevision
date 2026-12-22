// Who may do what. A person can hold several roles. The owner can do everything.
export const ROLES = {
  owner: 'Owner',
  manager: 'Account manager',
  recruiter: 'Recruiter',
  accounts: 'Accounts'
};

const RIGHTS = {
  'clients.view': ['manager', 'accounts'],
  'clients.edit': ['manager'],
  'jobs.view': ['manager', 'recruiter'],
  'jobs.edit': ['manager'],
  candidates: ['manager', 'recruiter'],
  'cv.send': ['manager'],
  'placements.view': ['manager', 'recruiter', 'accounts'],
  'placements.edit': ['manager'],
  invoices: ['accounts'],
  owner: []
};

export const can = (user, right) => {
  if (!RIGHTS[right]) throw new Error(`Unknown right: ${right}`);
  return user.roles.includes('owner') || user.roles.some((r) => RIGHTS[right].includes(r));
};
