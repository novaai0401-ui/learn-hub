---
title: Multimodal models and the open-weight wave (2021 to 2025)
description: CLIP and contrastive learning, diffusion images, GPT-4V and native multimodality; LLaMA, Mistral, Qwen and DeepSeek; with a CLIP-style matching experiment.
minutes: 15
objectives:
  - Explain contrastive image-text training and run a CLIP-style match
  - Trace the open-weight timeline and what "open" means
  - Discuss the open vs closed trade-off with evidence
---

## Explain it like I'm 10

**Multimodal** means a model that handles more than words: pictures, sound, video. The trick that made it work: show a
model millions of photos with their captions and teach it to put a photo and its correct caption **close together** on
its "meaning map", and wrong captions far apart. Then you can ask "which caption fits this photo?" for photos it has never
seen. That is **CLIP** (2021).

**Open weights** means a company publishes the model's learned numbers (its **weights**) so anyone can download and run it
on their own computer, like publishing a recipe instead of only selling the cake. **Closed** models are only available
through the company's website or API.

**Example:** you can download an open-weight model and run it on a laptop with no internet. You can only use a closed
model by sending your question to the company's servers.

Now the full adult version.

## Multimodal timeline

| Date | Work |
|---|---|
| Jan 2021 | CLIP (OpenAI): contrastive pretraining on 400M image-text pairs; zero-shot ImageNet classification |
| Jan 2021 | DALL-E; then diffusion models (DDPM 2020) power DALL-E 2, Imagen and Stable Diffusion (Aug 2022, open weights) |
| Apr 2022 | Flamingo (DeepMind): a frozen LLM reads image features through cross-attention |
| Mar 2023 | GPT-4 with image input (released to users as GPT-4V, Sep 2023); LLaVA (open) |
| Dec 2023 | Gemini 1.0: trained natively on interleaved modalities |
| May 2024 | GPT-4o: one model across text, audio and image with low-latency voice |
| Feb 2024 onward | Video generation (Sora preview, then Veo and others) |

## CLIP-style matching

Contrastive training makes a similarity matrix where the diagonal (true pairs) is high. Here the "encoders" are fixed
projections of shared hidden concepts plus noise, which is what a trained CLIP approximates.

```python run
import numpy as np
rng = np.random.default_rng(0)
captions = ["a dog on grass", "a red car", "a bowl of soup", "a cat asleep"]
concepts = rng.normal(0, 1, (4, 16))                          # what each pair is about
img = concepts + rng.normal(0, 0.3, (4, 16))   # image encoder output
txt = concepts + rng.normal(0, 0.3, (4, 16))   # text encoder output
norm = lambda M: M / np.linalg.norm(M, axis=1, keepdims=True)
S = norm(img) @ norm(txt).T                                   # cosine similarity matrix
print(np.round(S, 2))
for i in range(4):
    print(f"image {i} -> '{captions[int(S[i].argmax())]}'")
temperature = 0.07
logits = S / temperature
log_softmax = logits - np.log(np.exp(logits).sum(1, keepdims=True))
print("InfoNCE loss:", round(float(-np.diag(log_softmax).mean()), 4))
```

The InfoNCE loss is a softmax cross-entropy over each row: pick the right caption from the batch. CLIP used a symmetric
version over rows and columns and a batch of 32,768. Deeper: [ViT and multimodal](/learn/llm-internals/12-multimodal-and-evaluation/01-vit-and-multimodal).

## The open-weight wave

| Date | Release | Note |
|---|---|---|
| Feb 2023 | LLaMA (Meta) | Research licence; weights leaked within a week; sparked Alpaca, Vicuna and llama.cpp |
| Jul 2023 | Llama 2 | Commercial use allowed under Meta's licence |
| Sep and Dec 2023 | Mistral 7B, Mixtral 8x7B | Apache 2.0; Mixtral popularised open mixture-of-experts |
| 2023 to 2025 | Qwen (Alibaba) series | Strong multilingual and coding models, many under Apache 2.0 |
| Apr 2024 | Llama 3 | 8B and 70B; Llama 3.1 405B in July 2024 |
| Jan 2025 | DeepSeek-R1 | Open-weight reasoning model under MIT licence; strong results at reported low training cost |
| Aug 2025 | gpt-oss (OpenAI) | OpenAI's first open-weight LLMs since GPT-2, Apache 2.0 |

**What "open" means**: open weights is not open source. The Open Source Initiative's Open Source AI Definition 1.0
(October 2024) requires enough information about training data, the code and the weights to rebuild the system. Most
"open" models release weights only, often under custom licences with use restrictions (Llama's licence, for example). A
few, such as AI2's OLMo and some Hugging Face projects, release data and training code too.

## Exercise: the InfoNCE loss

For a 3x3 similarity matrix and temperature 0.1, compute the row-wise InfoNCE loss (mean of minus the log-softmax on the
diagonal), rounded to 4.

```python exercise id=infonce
import numpy as np
S = np.array([[0.9, 0.1, 0.0],
              [0.2, 0.8, 0.1],
              [0.0, 0.3, 0.7]])
t = 0.1
loss = 0.0  # TODO
print(round(float(loss), 4))
```

```python solution id=infonce
import numpy as np
S = np.array([[0.9, 0.1, 0.0],
              [0.2, 0.8, 0.1],
              [0.0, 0.3, 0.7]])
t = 0.1
logits = S / t
logsm = logits - np.log(np.exp(logits).sum(1, keepdims=True))
loss = -np.diag(logsm).mean()
print(round(float(loss), 4))
```

```text expect id=infonce
0.0076
```

## Interview check

**Q: How does CLIP train?**
> Two encoders, image and text, trained so matching pairs have high cosine similarity and mismatched pairs in the batch low, with a symmetric InfoNCE loss and a learned temperature, on hundreds of millions of web pairs.

**Q: Why does CLIP do zero-shot classification?**
> Turn each class name into a caption ("a photo of a dog"), embed them, and pick the caption closest to the image embedding. No task-specific training.

**Q: Open weights vs open source?**
> Open weights releases the trained parameters; open source AI (OSI definition 1.0, 2024) also requires the code and enough data information to reproduce training. Most popular "open" models are open weights under custom licences.

**Q: Why did LLaMA matter?**
> It gave researchers capable weights in 2023; the leak plus llama.cpp, Alpaca and LoRA fine-tuning created the open ecosystem of local models, quantisation tools and fine-tunes.

**Q: Why did DeepSeek-R1 cause a stir in January 2025?**
> An open-weight MIT-licensed reasoning model near the best closed models on maths and coding benchmarks, with a paper describing RL from verifiable rewards and a reported low training cost, which challenged assumptions about cost and about closed labs' lead. The cost figure covered only the final run, a point often missed.
