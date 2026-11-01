import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw/http";
import { describe, expect, it } from "vitest";
import { server } from "./mocks/node";
import { TodoApp } from "./TodoApp";

describe("TodoApp", () => {
  it("shows loading, then the list from the API", async () => {
    render(<TodoApp />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    const list = await screen.findByRole("list", { name: "Todo list" });
    expect(within(list).getByText("Write tests")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("adds a todo and clears the input", async () => {
    const user = userEvent.setup();
    render(<TodoApp />);
    await screen.findByRole("list", { name: "Todo list" });

    const input = screen.getByLabelText("New todo");
    await user.type(input, "Ship it");
    await user.click(screen.getByRole("button", { name: "Add" }));

    expect(await screen.findByText("Ship it")).toBeInTheDocument();
    expect(input).toHaveValue("");
  });

  it("sends the trimmed title to the server", async () => {
    let received: unknown;
    server.use(
      http.post("*/api/todos", async ({ request }) => {
        received = await request.json();
        return HttpResponse.json({ id: 9, title: "x", done: false }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    render(<TodoApp />);
    await screen.findByRole("list", { name: "Todo list" });
    await user.type(screen.getByLabelText("New todo"), "  spaced  {Enter}");
    await screen.findByText("x");
    expect(received).toEqual({ title: "spaced" });
  });

  it("validates an empty title without calling the API", async () => {
    const user = userEvent.setup();
    render(<TodoApp />);
    await screen.findByRole("list", { name: "Todo list" });
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Title is required");
  });

  it("shows an error when loading fails", async () => {
    server.use(http.get("*/api/todos", () => new HttpResponse(null, { status: 500 })));
    render(<TodoApp />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load todos");
  });

  it("keeps the input when saving fails", async () => {
    server.use(http.post("*/api/todos", () => HttpResponse.error()));
    const user = userEvent.setup();
    render(<TodoApp />);
    await screen.findByRole("list", { name: "Todo list" });
    const input = screen.getByLabelText("New todo");
    await user.type(input, "Lost{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save todo");
    expect(input).toHaveValue("Lost");
  });
});
