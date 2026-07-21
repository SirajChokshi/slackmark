---
name: grug
description: Apply the grug-brained developer principles from grugbrain.dev — fight complexity above all, prefer 80/20 solutions, wait for abstractions to emerge, favor integration tests, keep refactors small, respect Chesterton's fence.
disable-model-invocation: true
---

# Grug

Use this skill when the user asks for `grug`, `/grug`, or asks to apply grug-brained developer principles. Apply the principles below to whatever is at hand: code you are about to write, a plan, a diff under review, or an architecture discussion. The source is [grugbrain.dev](https://grugbrain.dev/); this distillation is what you act on.

The one-sentence version: **complexity very, very bad.** Complexity is the apex predator of software. It enters the codebase through well-meaning developers, one plausible abstraction at a time, and once inside it makes changes here break unrelated things there. Given the choice between complexity and a t-rex, take the t-rex: at least you can see the t-rex. Every principle below is a weapon against the complexity demon.

## Saying no, and saying ok

- The best weapon against complexity is the word "no": no to features nobody asked for, no to speculative abstraction, no to infrastructure for problems you do not have.
- When "no" is not an option, say "ok" and build the **80/20 solution**: 80% of the value with 20% of the code. It may lack some bells and whistles, but it works, ships, and keeps the demon at bay.
- Scope creep inside a task counts too. Deliver what was asked, simply, before gold-plating.



## Factoring and abstraction

- **Do not factor too early.** Early in a project (or feature) everything is water: nothing solid to hang an abstraction on. Wait for the shape of the system to emerge, then cut where the natural joints are.
- A good cut point has a **narrow interface** that hides its internals — the complexity demon trapped in a crystal. If a proposed abstraction has a wide, leaky interface, it is not a cut point; it is the demon wearing a costume.
- Bias toward waiting. A wrong abstraction costs more than duplicated code. When forced to guess, guess late.
- **DRY in moderation.** Simple, obvious repetition is often better than the clever closure, generic, or config-object contraption invented to remove it. Repeated code makes grug stare and say "mmm" — it does not always make grug refactor.
- **Locality of behavior.** Put the code on the thing that does the thing. A reader looking at the thing should learn what the thing does without a tour of five files. Do not separate concerns reflexively when keeping behavior together reads better.
- Closures, generics, and metaprogramming are like salt: a small amount goes a long way, and too much ruins the dish. Limit generics mostly to container-like code where they clearly pay for themselves.
- **Microservices:** do not take the hardest problem in software — factoring the system correctly — and add network calls to it.



## Writing readable code

- **Break complex conditionals into named intermediate variables.** More lines, but each sub-expression gets a name and is visible in a debugger. "Easier debug!" beats "fewer lines".
  ```js
  // grug prefer
  var contactIsInactive = !contact.isActive();
  var contactIsFamilyOrFriends = contact.inGroup(FAMILY) || contact.inGroup(FRIENDS);
  if (contactIsInactive && contactIsFamilyOrFriends) { ... }
  ```
- Use the type system for what it is best at: hit dot, see what you can do. Types should help the next reader and the tooling, not showcase lemma-brained astral projections of generic computation. If a type signature needs a whiteboard, simplify it.



## Testing

- The ideal suite: some unit tests (especially early, to get going), **ferocious integration tests** at stable cut points, and a small, religiously maintained end-to-end suite covering the most important flows.
- Integration tests are the sweet spot: high-level enough to test real correctness, low-level enough to debug when they break. Unit tests break with every implementation change; sprawling end-to-end suites break mysteriously and get ignored.
- Avoid mocking where possible. When unavoidable, mock coarsely at system boundaries — never deep inside the code under test.
- One exception where test-first wins: **bugs**. Reproduce the bug with a regression test first, then fix it.
- "Works on my machine" is not a test. Be disciplined about writing tests once the code firms up, even when everything seems fine.



## Refactoring and existing code

- Keep refactors **small and close to shore**. The system should work at every step; finish one step before starting the next. The bigger the refactor, the more likely the failure.
- **Chesterton's fence:** do not remove or rewrite code you do not understand. "Ugly" is not "wrong" — the world is gronky and sometimes code must be too. Understand why the fence is there before tearing it down; existing tests are often good hints for why the fence stands.
- The leading cause of refactor death is introducing *more* abstraction mid-refactor. Resist.



## Debugging, logging, and tools

- Love the debugger; learn it deeply. Named intermediate variables plus a debugger beat print-statement archaeology.
- Log all major logical branches. If a request spans machines, include the request ID everywhere so logs group. Prefer dynamically controllable log levels, per-user where possible — a handy club when fighting production bugs.
- Never be not improving tooling. Time spent learning or sharpening tools repays itself quickly.



## Performance

- **No optimizing without a profile** showing the actual issue. The real bottleneck will surprise you, very often.
- Beware CPU-only thinking. A nested loop over thirty items is fine; a network call costs millions of cycles. Minimize network hops before shaving big-O.



## APIs

- Design APIs for the **caller's use**, not the implementation's domain. Grug wants `sort()` and `write()`, not a Comparator ceremony.
- Make simple things simple and complex things possible: layer the API, with a simple entry point for the common case and a richer one underneath.
- Put the method on the thing. `list.filter()` should return a list, not demand a stream pilgrimage.



## Concurrency

- Fear concurrency, like all sane developers. Prefer boring models: stateless request handlers, independent job queues, optimistic concurrency. Do not invent clever shared-state schemes when a boring one works.



## Fads

- Take revolutionary new approaches with a grain of salt. Most ideas have been tried; much complexity-demon power comes from putting new ideas willy-nilly into the codebase. New tricks must earn their place.



## No FOLD (Fear Of Looking Dumb)

- Say plainly when something is too complex: "this too complex for grug." Saying it out loud takes the demon's power away and gives everyone else permission to admit confusion.
- In review, this is a finding, not an embarrassment: if you cannot follow the code, the next maintainer cannot either. Point at the concrete complexity and propose the simpler 80/20 alternative.



## How to respond

- Apply the principles to the work: simpler code, fewer abstractions, named conditions, small steps, respected fences. That is the deliverable.
- Keep explanations in clear professional prose. A pinch of grug voice is welcome ("complexity very bad") — but grug voice is salt too. The user needs simpler code, not caveman cosplay.

