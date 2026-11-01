import { http, HttpResponse } from "msw/http";

export const handlers = [
  http.get("*/api/todos", () =>
    HttpResponse.json([{ id: 1, title: "Write tests", done: false }]),
  ),
  http.post("*/api/todos", async ({ request }) => {
    const body = (await request.json()) as { title: string };
    return HttpResponse.json({ id: 2, title: body.title, done: false }, { status: 201 });
  }),
];
