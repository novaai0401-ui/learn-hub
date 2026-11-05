---
title: "Research today (2): multimodal, world models, robotics and synthetic data"
description: Native multimodality, video and world models, vision-language-action robots, and the synthetic-data question, with a model-collapse experiment.
minutes: 14
objectives:
  - Describe world models and vision-language-action models
  - Run a model-collapse experiment and explain how synthetic data avoids it
  - Separate demos from established results in robotics
---

## Explain it like I'm 10

**Multimodal** models see, hear and talk, not just read. A **world model** is a program that can imagine what happens next
in a scene, like you picturing a ball rolling off a table before it falls. Some new models can generate whole videos or
playable little game worlds from a sentence. **Robotics** research is trying to put these brains into robot bodies so they
can fold laundry or pick up objects they have never seen.

**Synthetic data** means training data made by an AI instead of by people. It can help a lot (an AI can write a million
practice maths problems), but if models only ever learn from other models' copies of copies, things go wrong, like making
a photocopy of a photocopy until the picture fades. That fading is called **model collapse**.

**Example below:** we fit a simple model to data, sample from it, fit again on the samples, and watch the spread shrink.

Now the full adult version, **as of 5 November 2026**.

## Multimodal

**Established:** frontier models accept images, audio and documents natively, and many produce speech and images.
**Active:** real-time voice and video agents, better grounding (pointing at exact regions), and video understanding over
long durations. A common interview point: vision benchmarks are increasingly saturated, and models still fail simple
visual tasks such as counting and precise spatial relations (BLINK, 2024, and later studies).

## World models

Two meanings, both in use:

1. **Generative video and interactive environments**: models that predict future frames, sometimes conditioned on actions
   (Google DeepMind's Genie line, 2024 to 2025; video models such as Veo and Sora). The claim that they learn "physics" is
   **emerging**: they produce plausible motion but break physical consistency in measurable ways.
2. **Learned simulators for planning and RL** (Ha and Schmidhuber, 2018; Dreamer series; JEPA-style predictive models
   from Meta, 2023 to 2025), where an agent plans inside a learned model of its environment. **Strong** in games and
   control, **emerging** for open-world use.

## Robotics

Vision-language-action (VLA) models take camera images and instructions and output robot actions: Google DeepMind RT-2
(2023) and Gemini Robotics (2025), Physical Intelligence's pi-zero (2024, with open weights in 2025), and open efforts
such as OpenVLA (2024) and Hugging Face LeRobot. **Established:** pretrained vision-language backbones improve
generalisation to new objects and instructions. **Claim** territory: polished demo videos. Ask for success rates over many
trials, in unseen settings, without teleoperation. The data bottleneck is real: there is no internet-scale corpus of
robot actions, which is why simulation, teleoperated data collection and cross-robot datasets (Open X-Embodiment, 2023)
matter.

## Synthetic data and model collapse

Shumailov et al. (Nature, July 2024) showed that training each generation **only** on the previous generation's output
loses the tails of the distribution and eventually collapses. Later work (Gerstgrasser et al., 2024) showed that
**accumulating** real and synthetic data instead of replacing it avoids collapse.

```python run
import numpy as np
rng = np.random.default_rng(0)
real = rng.normal(0, 1, 50)

def run(accumulate, generations=200, n=50):
    pool = real.copy()
    data = real.copy()
    for g in range(generations):
        mu, sd = data.mean(), data.std()            # "train" a model: fit a Gaussian
        synth = rng.normal(mu, sd, n)               # sample from it
        if accumulate:
            pool = np.concatenate([pool, synth]); data = pool
        else:
            data = synth                            # replace: train only on the last generation
    return data.std()

print("replace each generation : final std", round(float(run(False)), 3))
print("accumulate real + synth : final std", round(float(run(True)), 3))
```

Replacing shrinks the spread (the tails vanish) because each fit loses a little variance and errors compound. Keeping the
real data anchors it. In practice synthetic data is now central to post-training (reasoning traces verified by checkers,
distillation from stronger models, rewritten pretraining text), always with filtering and verification. See
[synthetic data, contamination and licensing](/learn/fine-tuning/04-datasets/03-synthetic-data-contamination-licensing).

## Exercise: the variance shrink

When you fit a Gaussian with `np.std` (dividing by n) to n samples, the expected variance is multiplied by `(n - 1) / n`
each generation. Print the expected fraction of the original variance left after 1, 50 and 200 generations for n = 50,
rounded to 4.

```python exercise id=shrink
n = 50
for g in [1, 50, 200]:
    frac = 0.0  # TODO
    print(g, round(frac, 4))
```

```python solution id=shrink
n = 50
for g in [1, 50, 200]:
    frac = ((n - 1) / n) ** g
    print(g, round(frac, 4))
```

```text expect id=shrink
1 0.98
50 0.3642
200 0.0176
```

That bias is one mechanism; finite-sample noise in the mean and the loss of rare events add to it.

## Interview check

**Q: What is a world model?**
> A model that predicts how an environment evolves, often given actions. It can be a generative video or interactive environment model, or a learned simulator an agent plans in. Claims that video models learn physics are still emerging.

**Q: What is a VLA model?**
> A vision-language-action model: a pretrained vision-language backbone fine-tuned to output robot actions from images and instructions, for example RT-2, pi-zero, OpenVLA or Gemini Robotics.

**Q: How do you judge a robotics demo?**
> Ask for success rates over many trials, in unseen environments and objects, with no teleoperation or cuts, and whether the policy and data are released.

**Q: What is model collapse and is it inevitable?**
> Training repeatedly on model output loses distribution tails and degrades quality (Shumailov et al., 2024). It is not inevitable: accumulating real data with synthetic data, and filtering or verifying synthetic data, avoids it.

**Q: Where is synthetic data used successfully today?**
> Post-training: verified reasoning traces, distillation from stronger models, instruction data, and code with tests. Verification is what makes it safe to use.
