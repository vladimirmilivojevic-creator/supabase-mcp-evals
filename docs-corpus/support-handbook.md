# Support handbook (demo org)

This handbook applies to every organisation in the demo database: Acme Robotics and Globex Health. It defines how support tickets move through their statuses and how fast the team must react.

## Ticket statuses

A ticket is `open` when nobody has replied yet or the customer replied last. It is `pending` when the team is waiting for the customer. It is `closed` when the problem is solved or the customer confirmed it can be closed. A closed ticket has `closed_at` set; open and pending tickets do not.

## First-response targets

The first-response target is the time between `opened_at` and the first human reply. Urgent tickets must get a first response within 30 minutes, high-priority tickets within 4 hours, normal tickets within 1 business day and low-priority tickets within 3 business days.

| Priority | First-response target |
| --- | --- |
| urgent | 30 minutes |
| high | 4 hours |
| normal | 1 business day |
| low | 3 business days |

Targets run around the clock for urgent tickets and on business days for all other priorities.

## Escalation

An urgent ticket that has no reply after 30 minutes is escalated to the on-call engineer of the project. A high-priority ticket without a reply after 4 hours goes to the team lead. Escalation never changes the priority; only the customer or the team lead can change it.

## Priorities

Use `urgent` only when production is down or data is at risk, for example failed logins for all users or a broken Row Level Security policy. Use `high` for degraded production, `normal` for questions and bugs with a workaround, and `low` for feature requests.
