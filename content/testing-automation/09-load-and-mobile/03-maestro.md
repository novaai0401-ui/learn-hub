---
title: Mobile flows with Maestro
description: YAML flows, built-in waiting, and Maestro versus Appium.
minutes: 13
objectives:
  - Write and run a Maestro flow
  - Explain how it tolerates flakiness
  - Choose between Maestro and Appium
---

## Explain it like I'm 10

Maestro is a simpler tool for testing mobile apps. You write flows in a plain YAML file, like "tap Login, type email", and Maestro waits automatically for things to appear. It is easier than Appium but more limited.

It is like giving a babysitter a short list: "open the fridge, take out the milk, pour a glass". They wait for the fridge door to open before reaching in, without being told.

Tiny example: a flow says launch app, tap on "Sign in", input text "sam@test.com", assert visible "Welcome". Tags like "smoke" let you run only the quick flows in CI.

Words to know:
- Maestro: a mobile UI testing tool using YAML flows.
- Flow: a list of steps to perform.
- YAML: a plain text format for structured data.
- Built-in waiting: automatically waiting for elements.
- Tag: a label to filter flows.
- Appium: a more flexible but more complex mobile tool.

## Setup

```bash
curl -fsSL "https://get.maestro.mobile.dev" | bash
```

That is the CLI (`cli-2.12.0` when checked). It needs a Java runtime. Maestro Studio is a separate desktop app with installers for Windows, macOS and Linux, used to build flows visually. On Android it supports the API levels listed in its docs, so check that your emulator image is one of them; on iOS it needs Xcode and drives simulators.

```yaml
# flows/login.yaml
appId: com.example.app
---
- launchApp:
    clearState: true
- tapOn: "Email"
- inputText: "ada@example.test"
- tapOn: "Sign in"
- assertVisible: "Welcome"
- takeScreenshot: logged-in
```

```bash
maestro test flows/login.yaml
maestro test --format junit --output report.xml flows/
maestro test --include-tags=smoke --exclude-tags=wip flows/
maestro test --shard-split 4 flows/     # share flows across 4 devices
maestro hierarchy                       # print the current view tree
```

Maestro waits for UI to settle and retries lookups itself, with no explicit waits. Flows are interpreted, so there is no compile step.

## How it finds elements

`tapOn: "Sign in"` matches on visible text. That breaks under translation, so prefer `id`, which reads `testID` in React Native and the resource id on Android:

```yaml
- tapOn:
    id: "login-button"
- assertVisible:
    text: "Welcome"
    enabled: true
```

Because the matching goes through the accessibility and view hierarchy, an element with no label or id is invisible to it. The fix belongs in the app, and it helps accessibility too.

## Structuring a suite

A real suite shares a login flow, passes values in, and only waits explicitly where the app is truly slow:

```yaml
# flows/checkout.yaml
appId: com.example.app
tags: [smoke]
env:
  EMAIL: ada@example.test
---
- runFlow:
    file: common/login.yaml
    env: { USER_EMAIL: "${EMAIL}" }
- runFlow:
    when: { visible: "Allow notifications" }
    commands:
      - tapOn: "Allow"
- extendedWaitUntil:
    visible: "Order placed"
    timeout: 20000
- retry:
    maxRetries: 2
    commands:
      - tapOn: "Refresh"
- runScript: scripts/make-order.js
```

| Feature | Use |
|---|---|
| `runFlow` with `file` | Reuse a sub-flow |
| `runFlow` with `when` | Handle a dialog that only sometimes appears |
| `env` and `${VAR}` | Pass data in; override with `maestro test -e EMAIL=x` |
| `extendedWaitUntil` | One genuinely slow step |
| `retry` | Bounded retry of a flaky block; use sparingly |
| `runScript` | JavaScript for data setup, including HTTP calls |
| `tags` with `config.yaml` | Workspace-wide selection policy; CLI flags take precedence |

With both flags, `--include-tags` and `--exclude-tags` combine as AND. Commas inside one flag mean OR.

## CI

An Android emulator job on a Linux runner, or a device cloud. `maestro cloud` uploads the app and flows to Maestro's hosted devices, and third-party farms such as BrowserStack run flows too, with their own sharding. Always set `clearState` or `clearKeychain` where a flow relies on a clean start, because state left by the previous flow is the most common cause of a flow that passes alone and fails in a suite.

## Limits

Maestro runs as an external driver, so it cannot reach app internals, and complex data-driven logic turns into awkward YAML plus scripts. Physical iOS devices have historically been a gap: check the current docs before promising them. It is not a performance tool.

| | Maestro | Appium |
|---|---|---|
| Language | YAML | Any WebDriver client |
| Setup | Small | Larger, drivers per platform |
| Power | Simple flows, JS hooks | Full programmatic control |
| Waiting | Automatic | Explicit, in your client |
| Fit | Fast smoke flows, React Native, Flutter | Large suites and complex logic |

```ts run
// Each step auto-retries until the element appears.
const screens = [["Loading"], ["Loading"], ["Email", "Sign in"]];
let t = 0;
function tapOn(text: string) {
  for (let i = 0; i < 5; i++) {
    const s = screens[Math.min(t++, screens.length - 1)];
    if (s.includes(text)) return `tap ${text} after ${i + 1} looks`;
  }
  throw new Error(`${text} not found`);
}
console.log(tapOn("Email"));
```

## Exercise: filter flows by tags

Implement the tag rules. A flow is selected if it has at least one include tag (or `include` is empty) **and** none of the exclude tags. Print the selected names, comma-separated.

```ts exercise id=tags
const flows = [
  { name: "login", tags: ["smoke"] },
  { name: "checkout", tags: ["smoke", "wip"] },
  { name: "profile", tags: ["regression"] },
  { name: "untagged", tags: [] as string[] },
];
function select(include: string[], exclude: string[]) {
  return ""; // TODO
}
console.log(select(["smoke"], ["wip"]));
console.log(select([], ["wip"]));
```

```text expect id=tags
login
login,profile,untagged
```

```ts solution id=tags
const flows = [
  { name: "login", tags: ["smoke"] },
  { name: "checkout", tags: ["smoke", "wip"] },
  { name: "profile", tags: ["regression"] },
  { name: "untagged", tags: [] as string[] },
];
function select(include: string[], exclude: string[]) {
  return flows
    .filter((f) => (include.length === 0 || f.tags.some((t) => include.includes(t))) && !f.tags.some((t) => exclude.includes(t)))
    .map((f) => f.name)
    .join(",");
}
console.log(select(["smoke"], ["wip"]));
console.log(select([], ["wip"]));
```

## Exercise: parse a flow

Parse the simple `- command: value` lines into `command=value`, skipping the header before `---`.

```ts exercise id=flow
const yaml = `appId: com.x
---
- tapOn: Email
- inputText: ada
- assertVisible: Welcome`;
// TODO
```

```text expect id=flow
tapOn=Email
inputText=ada
assertVisible=Welcome
```

```ts solution id=flow
const yaml = `appId: com.x
---
- tapOn: Email
- inputText: ada
- assertVisible: Welcome`;
for (const line of yaml.split("---")[1].trim().split("\n")) {
  const [, c, v] = line.match(/^- (\w+): (.*)$/)!;
  console.log(`${c}=${v}`);
}
```

## Interview check

**Q: Why choose Maestro?**
> Quick to adopt, readable YAML, automatic waiting. It suits smoke flows.

**Q: When would you stay on Appium?**
> When you need complex logic, a language-based framework, or deep device control.

**Q: How does Maestro treat flakiness?**
> It tolerates delays by waiting for UI idle and retrying element lookups.

**Q: How do you run Maestro in CI?**
> Against an emulator or a device cloud, with `--format junit` for reporting, tags to choose the PR subset, and `--shard-split` across devices.

**Q: How do you reuse steps?**
> `runFlow` with `file`, passing data through `env`. `runFlow` with `when` handles conditional dialogs without branching in the main flow.
