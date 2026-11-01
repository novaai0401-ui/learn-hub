export type Todo = { id: number; title: string; done: boolean };

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json() as Promise<T>;
}

export const listTodos = () => fetch("/api/todos").then((r) => json<Todo[]>(r));

export const addTodo = (title: string) =>
  fetch("/api/todos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  }).then((r) => json<Todo>(r));
