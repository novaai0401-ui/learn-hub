---
title: Mobile flows with Maestro
description: YAML flows, built-in waiting, and Maestro versus Appium.
minutes: 8
objectives:
  - Write and run a Maestro flow
  - Explain how it tolerates flakiness
  - Choose between Maestro and Appium
---

## Setup

```bash
curl -fsSL "https://get.maestro.mobile.dev" | bash
```

Or use Maestro Studio's installer on Windows; check the current docs for the option that suits your platform.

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
```

Maestro waits for UI to settle and retries lookups itself, with no explicit waits. Flows are interpreted, so there is no compile step.

| | Maestro | Appium |
|---|---|---|
| Language | YAML | Any WebDriver client |
| Setup | Small | Larger, drivers per platform |
| Power | Simple flows, JS hooks | Full programmatic control |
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
> Against an emulator or a cloud service, with JUnit output for reporting.

**Q: How do you reuse steps?**
> With `runFlow` to include subflows, such as a login flow.
