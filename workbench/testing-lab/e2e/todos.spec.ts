import { expect, test } from "@playwright/test";

// This lab has no backend, so the network is mocked at the browser boundary.
test.beforeEach(async ({ page }) => {
  const todos = [{ id: 1, title: "Write tests", done: false }];
  await page.route("**/api/todos", async (route) => {
    if (route.request().method() === "POST") {
      const { title } = route.request().postDataJSON();
      const todo = { id: todos.length + 1, title, done: false };
      todos.push(todo);
      await route.fulfill({ status: 201, json: todo });
    } else {
      await route.fulfill({ json: todos });
    }
  });
});

test("loads and adds a todo", async ({ page }) => {
  await page.goto("/");
  const list = page.getByRole("list", { name: "Todo list" });
  await expect(list.getByRole("listitem")).toHaveText(["Write tests"]);

  await page.getByLabel("New todo").fill("Ship it");
  await page.getByRole("button", { name: "Add" }).click();

  await expect(list.getByRole("listitem")).toHaveText(["Write tests", "Ship it"]);
  await expect(page.getByLabel("New todo")).toBeEmpty();
});

test("shows an error when the API fails", async ({ page }) => {
  await page.route("**/api/todos", (route) => route.fulfill({ status: 500 }));
  await page.goto("/");
  await expect(page.getByRole("alert")).toHaveText("Could not load todos");
});
