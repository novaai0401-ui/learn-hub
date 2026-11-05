---
title: "Kata: the bowling game"
description: Spares, strikes and the moment where design must change before a test can pass.
minutes: 13
objectives:
  - Drive a stateful scorer
  - Refactor under red pressure correctly
  - Choose rolls over frames as a design result
---

## Explain it like I'm 10

This kata uses TDD to build a ten-pin bowling scorer. It is famous because, partway through, the design has to change before the next test can pass, which teaches you to refactor first.

Bowling rules in short: a game has 10 frames. In each you get up to two rolls to knock down 10 pins. A spare is all 10 in two rolls, and scores 10 plus the next roll. A strike is all 10 in one roll, and scores 10 plus the next two rolls. The tenth frame gives bonus rolls.

Tiny example: all rolls hit nothing, so the score is 0. All rolls hit 1 pin, so 20 rolls make 20. A spare of 5 and 5, then a 3, gives that frame 13. A perfect game of twelve strikes scores 300.

Words to know:
- Frame: one turn, up to two rolls.
- Roll: one throw of the ball.
- Spare: all 10 pins in two rolls of a frame.
- Strike: all 10 pins in the first roll.
- Bonus: extra points from following rolls.
- Refactor first: changing the design before adding the next feature.
- Validation: rejecting impossible rolls, like 11 pins.

## Rules

Ten frames; a spare scores 10 plus the next roll; a strike scores 10 plus the next two; the tenth frame gets bonus rolls. A perfect game is 300.

## The test list

Gutter game → 0; all ones → 20; one spare; one strike; perfect game.

## The cycles

**1.** All zeros: `score()` returns 0.

**2.** All ones: `roll(p)` adds to a running total. Green.

**3.** One spare: `[5,5,3]` then zeros should be 16. The running total can't do this: `score` needs to see future rolls. Stop. *Comment out the failing test (back to green), refactor to store rolls in an array and compute in `score`, then restore the test.* Never refactor on red. Martin's version highlights this moment.

**4.** Spare now passes with a frame loop. Extract `isSpare`.

**5.** One strike: `[10,3,4]` → 24. Frame advances by one roll, not two. Extract `isStrike`, `strikeBonus`, `spareBonus`.

**6.** Perfect game passes without new code. A test which passes first time asks a question: did it add value? Here it confirms the tenth frame works, since the loop counts frames and never treats bonus rolls as frames.

```typescript run
class Game {
  private rolls: number[] = [];
  roll(p: number) { this.rolls.push(p); }
  score() {
    let s = 0, i = 0;
    const r = this.rolls;
    for (let f = 0; f < 10; f++) {
      if (r[i] === 10) { s += 10 + r[i + 1] + r[i + 2]; i += 1; }
      else if (r[i] + r[i + 1] === 10) { s += 10 + r[i + 2]; i += 2; }
      else { s += r[i] + r[i + 1]; i += 2; }
    }
    return s;
  }
}
const play = (rs: number[]) => { const g = new Game(); rs.forEach((p) => g.roll(p)); return g.score(); };
console.log("gutter", play(Array(20).fill(0)));
console.log("ones", play(Array(20).fill(1)));
console.log("spare", play([5, 5, 3, ...Array(17).fill(0)]));
console.log("strike", play([10, 3, 4, ...Array(16).fill(0)]));
console.log("perfect", play(Array(12).fill(10)));
```

The design lesson: an object-rich `Frame` hierarchy, which many people predict, turned out unnecessary. Tests pulled a smaller design. That is an anecdote, not a law, but it is often how the kata goes.

## Exercise: validate rolls

Add validation, test-first: reject a roll outside 0 to 10 and print the message.

```typescript exercise id=bowl
class Game {
  rolls: number[] = [];
  roll(p: number) { this.rolls.push(p); } // TODO throw Error("bad roll") if invalid
}
const g = new Game();
g.roll(10);
for (const p of [-1, 11]) { try { g.roll(p); console.log("accepted"); } catch (e) { console.log((e as Error).message); } }
console.log(g.rolls.length);
```

```text expect id=bowl
bad roll
bad roll
1
```

```typescript solution id=bowl
class Game {
  rolls: number[] = [];
  roll(p: number) {
    if (p < 0 || p > 10) throw new Error("bad roll");
    this.rolls.push(p);
  }
}
const g = new Game();
g.roll(10);
for (const p of [-1, 11]) { try { g.roll(p); console.log("accepted"); } catch (e) { console.log((e as Error).message); } }
console.log(g.rolls.length);
```

## Interview check

**Q: A new test needs a redesign. What do you do?**
> Return to green by disabling it, refactor safely, restore it, then implement.

**Q: Why never refactor on red?**
> You lose the signal that tells you the refactor preserved behaviour.

**Q: A test passes the first time. Now what?**
> Be suspicious. Check it can fail, and keep it only if it documents something valuable.

**Q: What did tests do to the design here?**
> They replaced a running total with stored rolls, and showed a Frame class was not needed.

**Q: Is that proof TDD gives better design?**
> No. Design feedback helps, but skill still decides.
