import { useEffect, useState, type FormEvent } from "react";
import { addTodo, listTodos, type Todo } from "./api";

export function TodoApp() {
  const [todos, setTodos] = useState<Todo[] | null>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    listTodos()
      .then((t) => live && setTodos(t))
      .catch(() => live && setError("Could not load todos"));
    return () => {
      live = false;
    };
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError("Title is required");
      return;
    }
    try {
      const todo = await addTodo(trimmed);
      setTodos((prev) => [...(prev ?? []), todo]);
      setTitle("");
      setError(null);
    } catch {
      setError("Could not save todo");
    }
  }

  return (
    <section aria-labelledby="todos-heading">
      <h1 id="todos-heading">Todos</h1>
      <form onSubmit={onSubmit} noValidate>
        <label htmlFor="new-todo">New todo</label>
        <input id="new-todo" value={title} onChange={(e) => setTitle(e.target.value)} />
        <button type="submit">Add</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {todos === null && !error && <p role="status">Loading</p>}
      {todos && (
        <ul aria-label="Todo list">
          {todos.map((t) => (
            <li key={t.id}>{t.title}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
