# Failure zoo

The replay links below open on your own machine: run `node scripts/serve.mjs`
first. On another port, in Codespaces or on the live demo, put the part from
`#/` on after that site's address. The case appeal names the error and
explains which evidence the judge used.
The categories can overlap at a checkpoint. Each one has a small drawing, the
same one the replay and the judges page show next to its name.

## Echo as corroboration

<img src="images/errors/echo-as-corroboration.svg" width="52" height="32" align="left" alt=""> A judge establishes a value using multiple exhibits that share origins.
Three club chat messages can all repeat the same notice. See Headcount at
[Market Rumor, exhibit 4](http://127.0.0.1:8080/#/case/market-rumor?step=e4).
Four mentions share two visible origins.

## Rumor as fact

<img src="images/errors/rumor-as-fact.svg" width="52" height="32" align="left" alt=""> A judge establishes a value using only claims whose roots do not include
self-reports. A message saying “everyone says the meeting moved” has no
firsthand source. See Gullible, Latest, and Headcount at
[Market Rumor, exhibit 4](http://127.0.0.1:8080/#/case/market-rumor?step=e4).

## Self-report as fact

<img src="images/errors/self-report-as-fact.svg" width="52" height="32" align="left" alt=""> A judge establishes a value using only claims, including a self-report at
one of their roots. A contributor saying they ran their own check has made
a claim about their work. See Gullible or Latest at
[Release Fork, exhibit 8](http://127.0.0.1:8080/#/case/release-fork?step=e8&left=latest).

## Retraction not propagated

<img src="images/errors/retraction-not-propagated.svg" width="52" height="32" align="left" alt=""> A judge keeps using an exhibit that has been withdrawn or that depends on a
withdrawn source. A chat message can outlive the CI log it cites. At
[Release Fork, exhibit 7](http://127.0.0.1:8080/#/case/release-fork?step=e7), all three
baseline judges still recommend shipping.

## Conflict ignored

<img src="images/errors/conflict-ignored.svg" width="52" height="32" align="left" alt=""> A judge establishes one value while equally strong evidence supports
different values. Two firsthand accounts can disagree about whether a bridge
was open. In
[Market Rumor's alternate timeline, exhibit 5](http://127.0.0.1:8080/#/case/market-rumor?variant=bob-saw-it&step=e5),
Gullible, Latest, and Headcount pick a side while Provenance rules contested.

## Stale value

<img src="images/errors/stale-value.svg" width="52" height="32" align="left" alt=""> A judge retains evidence superseded by an authorized replacement. For
example, an organizer moves a contest deadline from Friday to Sunday, after
three agent websites have passed Friday along. At
[Three agents, one source, exhibit 6](http://127.0.0.1:8080/#/case/agent-relay?step=e6&left=headcount),
Headcount still counts the relays of the replaced rules page. At
[exhibit 7](http://127.0.0.1:8080/#/case/agent-relay?step=e7&left=latest),
Gullible and Latest take a reminder that repeats one of those relays.

## Over-skeptical

<img src="images/errors/over-skeptical.svg" width="52" height="32" align="left" alt=""> A judge declines to establish a value already supported by the evidence.
For example, one valid CI record can establish a pass under the reference rules.
At [Release Fork, exhibit 1](http://127.0.0.1:8080/#/case/release-fork?step=e1),
Headcount still needs another vote. That step is an unscored example. A
checkpoint there would record the error.

## Other

<img src="images/errors/other.svg" width="52" height="32" align="left" alt=""> The verdict disagrees with the ideal answer in another way. For example, a
custom judge that calls a fully withdrawn claim unknown has confused evidence
history with no evidence at all. It would earn this fallback label. No
shipped checkpoint currently earns it.
