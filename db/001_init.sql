create table users (
  id serial primary key,
  name text not null,
  email text not null unique,
  roles text[] not null,
  pass_hash text not null,
  must_change boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table sessions (
  token_hash text primary key,
  user_id int not null references users on delete cascade,
  expires_at timestamptz not null
);

create table login_failures (key text not null, at timestamptz not null default now());
create index on login_failures (key, at);

create table agency (
  id int primary key default 1 check (id = 1),
  name text not null default '',
  address text not null default '',
  state text not null default '',
  gstin text not null default '',
  email text not null default '',
  phone text not null default '',
  bank text not null default '',
  invoice_prefix text not null default 'HV-',
  next_invoice int not null default 1,
  gst_rate numeric(5,2) not null default 18
);
insert into agency default values;

create table clients (
  id serial primary key,
  name text not null,
  contact text not null default '',
  email text not null default '',
  phone text not null default '',
  address text not null default '',
  state text not null default '',
  gstin text not null default '',
  fee_type text not null check (fee_type in ('percent', 'fixed')),
  fee_value numeric(12,2) not null check (fee_value > 0),
  invoice_day int not null default 0 check (invoice_day >= 0),
  pay_days int not null default 30 check (pay_days >= 0),
  cover_days int not null default 90 check (cover_days >= 0),
  cover_restarts boolean not null default true,
  if_unfilled text not null default 'nothing' check (if_unfilled in ('refund', 'credit', 'nothing')),
  approved_by int references users,
  approved_on date,
  created_at timestamptz not null default now()
);

create table jobs (
  id serial primary key,
  client_id int not null references clients,
  title text not null,
  openings int not null default 1 check (openings > 0),
  skills text not null default '',
  experience text not null default '',
  salary text not null default '',
  location text not null default '',
  notice text not null default '',
  rounds text not null default '',
  notes text not null default '',
  recruiter_id int references users,
  target_on date,
  confirmed_on date,
  status text not null default 'open' check (status in ('open', 'filled', 'closed')),
  replaces_id int,
  created_at timestamptz not null default now()
);

create table candidates (
  id serial primary key,
  name text not null,
  email text not null default '',
  phone text not null default '',
  title text not null default '',
  employer text not null default '',
  experience text not null default '',
  location text not null default '',
  skills text not null default '',
  notice text not null default '',
  current_salary text not null default '',
  expected_salary text not null default '',
  withdrawn_on date,
  erased_on date,
  created_at timestamptz not null default now(),
  active_at timestamptz not null default now()
);
create index on candidates (lower(email));
create index on candidates (phone);

create table applications (
  id serial primary key,
  job_id int not null references jobs,
  candidate_id int not null references candidates on delete cascade,
  stage text not null default 'shortlisted'
    check (stage in ('shortlisted', 'ready', 'sent', 'interview', 'offer', 'joined', 'closed')),
  permission_on date,
  next_call_on date,
  summary text not null default '',
  sent_on date,
  offer_salary numeric(12,2),
  offer_on date,
  expected_on date,
  accepted_on date,
  updated_at timestamptz not null default now(),
  unique (job_id, candidate_id)
);
create index on applications (candidate_id);

create table interviews (
  id serial primary key,
  application_id int not null references applications on delete cascade,
  round int not null,
  on_date date not null,
  at_time text not null,
  mode text not null,
  place text not null default '',
  result text check (result in ('passed', 'rejected', 'missed')),
  feedback text not null default ''
);
create index on interviews (application_id);

create table placements (
  id serial primary key,
  application_id int not null unique references applications,
  joined_on date not null,
  cover_end date not null,
  salary numeric(12,2) not null,
  replaces_id int references placements,
  left_on date,
  left_reason text not null default '',
  covered boolean,
  outcome text check (outcome in ('replaced', 'refund', 'credit', 'nothing')),
  outcome_amount numeric(12,2),
  outcome_note text not null default ''
);
alter table jobs add foreign key (replaces_id) references placements;

create table checkins (
  placement_id int not null references placements on delete cascade,
  day int not null,
  done_on date not null,
  note text not null default '',
  primary key (placement_id, day)
);

create table invoices (
  id serial primary key,
  placement_id int not null references placements,
  status text not null default 'open' check (status in ('open', 'held', 'sent', 'paid', 'cancelled')),
  no text unique,
  fee numeric(12,2) not null,
  send_on date not null,
  sent_on date,
  due_on date,
  tax jsonb,
  parties jsonb
);
create unique index one_live_invoice on invoices (placement_id) where status <> 'cancelled';

create table payments (
  id serial primary key,
  invoice_id int not null references invoices,
  paid_on date not null,
  amount numeric(12,2) not null check (amount >= 0),
  tds numeric(12,2) not null default 0 check (tds >= 0)
);

create table files (
  id serial primary key,
  candidate_id int references candidates on delete cascade,
  client_id int references clients,
  name text not null,
  data bytea not null,
  created_at timestamptz not null default now(),
  check ((candidate_id is null) <> (client_id is null))
);
create index on files (candidate_id);
create index on files (client_id);

create table history (
  id serial primary key,
  at timestamptz not null default now(),
  user_id int references users,
  candidate_id int references candidates on delete cascade,
  client_id int references clients,
  text text not null
);
create index on history (candidate_id, at);
create index on history (client_id, at);
