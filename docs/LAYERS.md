# The three layers: what exists, what is next

Layer 3 is where Entoli is going: an app people simply talk to. Layers 1 and 2 are the steps on the way, and stay products of their own. One rule holds on every layer: **the AI only chooses among the features the app declares, under the commit contract.** Small, reversible things run after a visible pause with Undo; anything that cannot be undone, touches someone else, pays, sends or deletes waits for a yes; anything that leaves the app needs a yes to exactly what is shown. A plan or a choice the AI made is never silent.

| | Layer 1 · Menus | Layer 2 · Deep | Layer 3 · Full control |
|---|---|---|---|
| What it is | Entoli runs some features (a calendar, a menu) | The AI is woven into the app; without it the app works, but only partly | The AI runs the app; people just speak |
| Who understands | The device (no AI at runtime) | The AI, one request at a time | The AI, one sentence → a plan of steps |
| Voices | Text, Base, Max | Base, Max | Base, Max |
| Interview cost | 1× | 2× | 3× |

Base: people speak (or type), it acts and shows what it did. Max: the same, and it speaks back.

## Layer 1 · Menus — built

- On-device matching of phrases and details (no network, no AI cost), the commit contract, Undo.
- The developer picks which features Entoli runs (the Map: per feature, on the device, by the AI, or off).
- Text, Base or Max.

Next: nothing structural. Polish the phrase checks in the sandbox for apps with many similar features.

## Layer 2 · Deep — built

- The AI answers every new request (whole sentences, questions about the app), then acts through one declared feature, which waits for a yes.
- It reads the app's knowledge to answer honestly ("it can't export to PDF yet").

Next:
1. **AI-only features**: let the developer mark the features that exist only through the AI, so the app is visibly "partly usable without it", and explain that in the Studio and to the app's users.
2. Remember the last few turns, so a follow-up ("make it 4 instead") changes the card on screen.

## Layer 3 · Full control — first version built

What works now (SDK, server, Studio):

- **One sentence → a plan.** "Book Maya Friday and remind me at 2:30, then save the route" becomes one card with three steps. The AI plans (the server asks the model for up to 8 steps, only among declared features, each checked like a single choice). Without a model, the device splits the sentence into clauses and plans only if it understands every one; otherwise it falls back to one feature.
- **The contract applies to the plan as a whole**, using the strictest step: refused, then "do exactly this" (bound to a fingerprint of every step), then a yes, then the visible pause. A plan the AI made always waits for a yes. Nova's rule from ChoreMaxx: the AI never acts alone.
- **Missing details are asked for, step by step** ("Step 1, Book an appointment: With?").
- **The steps run in order, each on its own screen** (`navigate`, given by the app; Entoli's starter apps scroll to and highlight the screen).
- **It stops at the first failure** and says what was done. **One Undo takes back every step that ran, last first.**
- The card shows the plan as a checklist that ticks as it runs. Max speaks the reply and the result.

Next, in order:
1. **Results between steps**: let a step use what an earlier one returned ("find a free slot, then book it").
2. **Conversation**: the AI asks one question when something is unclear and carries on, instead of a new card.
3. **Roles**: per feature, who may ask for it and whose yes counts (ChoreMaxx: a child's request waits for a parent).
4. **Briefs**: the AI starts the conversation ("three things are overdue; shall I reschedule them?"), still as a plan waiting for a yes.
5. **Checks**: the sandbox tries plans as well as single phrases, and the Studio asks for feedback on them.
6. **Undo by voice**: "undo all of that".
