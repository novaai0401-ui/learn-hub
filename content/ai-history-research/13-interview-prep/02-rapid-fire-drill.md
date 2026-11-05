---
title: Rapid-fire drill
description: Forty short questions with one-line answers, and a scored drill you can run to test yourself.
minutes: 15
objectives:
  - Answer short factual questions instantly
  - Find and fix gaps quickly
---

## Explain it like I'm 10

This is a speed game. Each question has a short answer. Try to answer before you read it. If you miss one, go back to
that lesson. Being fast on the small facts frees your brain for the big questions.

Now the full adult version.

## Origins and winters

1. **Who coined "artificial intelligence"?** John McCarthy, in the 1955 Dartmouth proposal.
2. **First AI program?** Logic Theorist, Newell, Simon and Shaw, 1956.
3. **ELIZA?** Weizenbaum, MIT, 1966, keyword patterns; gave us the ELIZA effect.
4. **Perceptron year and author?** 1958, Frank Rosenblatt.
5. **Book that proved single-layer limits?** *Perceptrons*, Minsky and Papert, 1969.
6. **UK report behind the first winter?** Lighthill, 1973.
7. **US report that cut machine translation?** ALPAC, 1966.
8. **Famous commercial expert system?** XCON (R1) at DEC, from 1980.
9. **Second winter trigger?** Lisp-machine market collapse, 1987.
10. **A* published?** 1968, Hart, Nilsson and Raphael.

## Learning era

11. **Backprop Nature paper?** 1986, Rumelhart, Hinton, Williams.
12. **LSTM?** 1997, Hochreiter and Schmidhuber.
13. **LeNet-5?** 1998, LeCun et al.
14. **SVM paper?** Cortes and Vapnik, 1995.
15. **Random forests?** Breiman, 2001.
16. **Deep Blue beats Kasparov?** 1997.
17. **Neural probabilistic LM?** Bengio et al., 2003.
18. **ImageNet dataset?** 2009, Fei-Fei Li's group.
19. **AlexNet top-5 error?** 15.3% vs 26.2%, 2012.
20. **word2vec?** Mikolov et al., 2013.

## Transformer era

21. **Seq2seq?** Sutskever, Vinyals, Le, 2014.
22. **Attention for NMT?** Bahdanau, Cho, Bengio, 2014.
23. **ResNet?** He et al., 2015.
24. **AlphaGo vs Lee Sedol?** March 2016, 4-1.
25. **Transformer?** June 2017, Vaswani et al.
26. **BERT?** October 2018.
27. **GPT-3 size?** 175B parameters, 2020.
28. **Kaplan scaling laws?** January 2020.
29. **Chinchilla rule?** About 20 tokens per parameter, 2022.
30. **ChatGPT release?** 30 November 2022.

## Recent

31. **InstructGPT key finding?** 1.3B RLHF model preferred over 175B GPT-3.
32. **DPO?** 2023, preference optimisation without an RL loop.
33. **LLaMA?** February 2023.
34. **o1?** September 2024.
35. **DeepSeek-R1?** January 2025, MIT licence.
36. **MCP announced?** 25 November 2024.
37. **MCP governance since December 2025?** Agentic AI Foundation under the Linux Foundation.
38. **EU AI Act in force?** 1 August 2024.
39. **EU high-risk (Annex III) after the Omnibus?** 2 December 2027.
40. **GPAI systemic-risk compute threshold?** 10^25 training FLOPs.

## Scored drill

```python run
import random
random.seed(0)
deck = [("Perceptron year", "1958"), ("Transformer year", "2017"), ("ChatGPT year", "2022"),
        ("Chinchilla tokens per parameter", "20"), ("AlexNet top-5 error", "15.3%"),
        ("LSTM year", "1997"), ("Backprop Nature paper", "1986"), ("Lighthill report", "1973")]
random.shuffle(deck)
my_answers = {"Perceptron year": "1958", "Transformer year": "2017", "ChatGPT year": "2023",
              "Chinchilla tokens per parameter": "20", "LSTM year": "1997"}
score = 0
for q, a in deck:
    given = my_answers.get(q, "?")
    ok = given == a
    score += ok
    print(f"{'ok ' if ok else 'MISS'} {q}: {given} (answer {a})")
print(f"score {score}/{len(deck)}")
```

Edit `my_answers` with your own answers and re-run.

## Exercise: score a drill

Write `score(answers, key)` returning the number of exact matches and the list of missed questions (sorted). Print both.

```python exercise id=drill
key = {"Dartmouth": "1956", "AlexNet": "2012", "word2vec": "2013", "GPT-3": "2020", "o1": "2024"}
answers = {"Dartmouth": "1956", "AlexNet": "2012", "word2vec": "2014", "o1": "2024"}
def score(answers, key):
    return 0, []  # TODO
print(score(answers, key))
```

```python solution id=drill
key = {"Dartmouth": "1956", "AlexNet": "2012", "word2vec": "2013", "GPT-3": "2020", "o1": "2024"}
answers = {"Dartmouth": "1956", "AlexNet": "2012", "word2vec": "2014", "o1": "2024"}
def score(answers, key):
    missed = sorted(q for q, a in key.items() if answers.get(q) != a)
    return len(key) - len(missed), missed
print(score(answers, key))
```

```text expect id=drill
(3, ['GPT-3', 'word2vec'])
```

## Interview check

**Q: In one line, what changed in 2017?**
> The Transformer replaced recurrence with self-attention, making sequence models parallel and scalable.

**Q: In one line, what changed in 2020?**
> GPT-3 and Kaplan's scaling laws showed that predictable gains and in-context learning come from scale.

**Q: In one line, what changed in 2022?**
> Chinchilla corrected the compute-optimal ratio, and ChatGPT made RLHF-tuned LLMs a mass-market product.

**Q: In one line, what changed in 2024 to 2025?**
> Reasoning models trained with RL on verifiable rewards and test-time compute, open-weight models closing much of the gap, and MCP standardising tool use.

**Q: In one line, what is happening in 2026?**
> Long-horizon agents, efficient inference, the EU AI Act's transparency phase in force with high-risk duties delayed to 2027 and 2028, and an evaluation crisis pushing for better evals.
