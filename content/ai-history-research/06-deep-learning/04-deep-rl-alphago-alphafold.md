---
title: Deep reinforcement learning, from TD-Gammon to AlphaGo and AlphaFold (1992 to 2024)
description: Learning by trial and reward, the Q-learning update run on a tiny world, DQN on Atari, AlphaGo's mix of search and learning, and AlphaFold as the science payoff.
minutes: 15
objectives:
  - Implement tabular Q-learning and explain the Bellman target
  - Give the dates and key ideas of TD-Gammon, DQN, AlphaGo, AlphaZero and AlphaFold
  - Explain why RL came back in 2024 to 2026 as LLM post-training
---

## Explain it like I'm 10

Think about teaching a dog a trick with treats. You do not explain the trick. The dog tries things, and when it does the
right thing it gets a treat. Soon it repeats what earned treats. That is **reinforcement learning** (RL): learning from
**rewards** by trial and error.

The clever part is when the treat comes late. If a game is only won at the very end, which of the hundred earlier moves
deserve credit? RL passes the credit backwards a little at a time: "this square is good because the square after it is
good". That is the idea in the **Q-learning** code below.

**Example:** a robot in a hallway gets a treat only at the far right door. After a few tries it learns that the square
next to the door is worth a lot, the one before that slightly less, and so on back to the start.

Words to know: a **state** is where you are, an **action** is what you do, a **policy** is your rule for choosing
actions, and **Q(state, action)** is "how good is doing this here, counting future treats".

Now the full adult version.

## The timeline

| Year | Work | Why it matters |
|---|---|---|
| 1988 to 1989 | Sutton (temporal-difference learning), Watkins (Q-learning) | Learn values from the difference between successive predictions |
| 1992 | TD-Gammon (Tesauro, IBM) | A neural net trained by self-play with TD learning reached near world-champion backgammon |
| Dec 2013 / Feb 2015 | DQN (Mnih et al., DeepMind; arXiv 2013, Nature 2015) | One convolutional Q-network learned dozens of Atari games from pixels; experience replay and a target network made it stable |
| Mar 2016 | AlphaGo beats Lee Sedol 4-1 | Policy and value networks (trained on human games, then self-play) guiding Monte Carlo tree search |
| Oct and Dec 2017 | AlphaGo Zero, AlphaZero | No human games: self-play from scratch; AlphaZero also mastered chess and shogi |
| 2019 | AlphaStar (StarCraft II), OpenAI Five (Dota 2) | RL at huge scale in real-time, partially observed games |
| Nov 2020 | AlphaFold 2 at CASP14 | Protein structure prediction near experimental accuracy (supervised deep learning with attention, not RL); 2024 Nobel Prize in Chemistry to Hassabis and Jumper, shared with David Baker |
| 2017 to 2026 | RLHF, then RL from verifiable rewards | RL returned as the post-training step for LLMs (modules 08 and 09) |

AlphaGo is a good interview example of the **search plus learning** combination Sutton later called the two general
methods that scale (the "bitter lesson", 2019). AlphaFold is the standard example of deep learning changing a science,
but note it is mostly supervised learning, not RL.

## Q-learning, live

A six-square corridor. Reaching square 5 gives reward 1. The agent explores with probability 0.2 (epsilon-greedy) and
otherwise takes the best known action. The update moves `Q(s, a)` towards the **Bellman target** `r + gamma * max Q(s', .)`.

```python run
import numpy as np
rng = np.random.default_rng(0)
n_states, goal = 6, 5                    # a corridor 0..5; reward 1 for reaching state 5
Q = np.zeros((n_states, 2))              # actions: 0 = left, 1 = right
alpha, gamma, eps = 0.5, 0.9, 0.2
for episode in range(200):
    s = 0
    for t in range(50):
        a = int(rng.integers(2)) if rng.random() < eps else int(rng.choice(np.flatnonzero(Q[s] == Q[s].max())))   # break ties at random
        s2 = max(0, s - 1) if a == 0 else min(goal, s + 1)
        r = 1.0 if s2 == goal else 0.0
        target = r if s2 == goal else r + gamma * Q[s2].max()   # Bellman target
        Q[s, a] += alpha * (target - Q[s, a])                  # temporal-difference update
        s = s2
        if s == goal:
            break
print("greedy policy:", ["L" if Q[s].argmax() == 0 else "R" for s in range(goal)])
print("value of moving right:", np.round(Q[:goal, 1], 3).tolist())
```

The values come out as 0.9^4, 0.9^3, ... 1.0 = 0.656, 0.729, 0.81, 0.9, 1.0: each square is worth the discounted value of
the next one. Credit for the reward has flowed backwards, which is exactly what TD-Gammon and DQN did with a neural
network in place of the table.

## What DQN added

A table cannot cover every Atari screen, so DQN used a CNN to approximate `Q(screen, action)`. Naively that diverges.
Two fixes made it work: **experience replay** (train on random past transitions, breaking correlations) and a **target
network** (a slowly updated copy that computes the Bellman target). Real code looks like this:

```python
# PyTorch-style DQN loss (sketch)
q = online_net(states).gather(1, actions[:, None]).squeeze(1)
with torch.no_grad():
    target = rewards + gamma * (1 - done) * target_net(next_states).max(1).values
loss = torch.nn.functional.smooth_l1_loss(q, target)
```

## Exercise: one Q-learning update

With learning rate 0.5 and gamma 0.9, compute the new Q value for (a) Q = 0.2, reward 0, best next value 0.8, and
(b) Q = 0.0, reward 1, terminal next state (target is just the reward). Print both rounded to 4.

```python exercise id=q-update
def update(q, r, next_best, alpha=0.5, gamma=0.9, terminal=False):
    return q  # TODO: q + alpha * (target - q)
print(round(update(0.2, 0.0, 0.8), 4))
print(round(update(0.0, 1.0, 0.0, terminal=True), 4))
```

```python solution id=q-update
def update(q, r, next_best, alpha=0.5, gamma=0.9, terminal=False):
    target = r if terminal else r + gamma * next_best
    return q + alpha * (target - q)
print(round(update(0.2, 0.0, 0.8), 4))
print(round(update(0.0, 1.0, 0.0, terminal=True), 4))
```

```text expect id=q-update
0.46
0.5
```

By hand: target 0.9 x 0.8 = 0.72, then 0.2 + 0.5 x 0.52 = 0.46.

## Exercise: discounted return

The return is `sum_t gamma^t r_t`. With gamma 0.9, print the return of the reward sequences `[0, 0, 0, 1]` and
`[1, 1, 1]`, rounded to 4.

```python exercise id=disc-return
def ret(rewards, gamma=0.9):
    return 0.0  # TODO
print(round(ret([0, 0, 0, 1]), 4), round(ret([1, 1, 1]), 4))
```

```python solution id=disc-return
def ret(rewards, gamma=0.9):
    return sum(gamma ** t * r for t, r in enumerate(rewards))
print(round(ret([0, 0, 0, 1]), 4), round(ret([1, 1, 1]), 4))
```

```text expect id=disc-return
0.729 2.71
```

## Interview check

**Q: What is the Q-learning update?**
> Q(s,a) += alpha (r + gamma max_a' Q(s',a') - Q(s,a)). It is off-policy: it learns the value of the greedy policy while exploring with another, such as epsilon-greedy.

**Q: What made DQN stable?**
> Experience replay to decorrelate training samples and a separate, slowly updated target network for the Bellman target; together they stopped the divergence of Q-learning with neural function approximation.

**Q: How did AlphaGo work, and what changed with AlphaZero?**
> AlphaGo combined policy and value networks, trained on human games and then self-play RL, with Monte Carlo tree search. AlphaGo Zero and AlphaZero (2017) dropped human data and learned purely from self-play, and AlphaZero generalised to chess and shogi.

**Q: Is AlphaFold reinforcement learning?**
> No. AlphaFold 2 is supervised deep learning with attention over sequence alignments and residue pairs, trained on known structures. It is the best example of deep learning transforming a science, recognised by the 2024 Chemistry Nobel.

**Q: Why does game-playing RL matter for LLMs today?**
> The same ideas returned as post-training: RLHF uses a learned reward and PPO, and reasoning models use RL with verifiable rewards and sampling-based search at test time, which echoes AlphaGo's mix of learning and search.
