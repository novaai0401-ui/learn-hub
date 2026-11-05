---
title: Nested vs flat resources
description: When /customers/{id}/orders is right, why deep nesting hurts, the one-level rule, canonical URIs, and how nesting interacts with authorization.
minutes: 12
objectives:
  - Decide between nested and flat URIs using ownership and lifecycle
  - Keep nesting to one level with a canonical flat URI
  - Use nesting as a scoping (and authorization) tool, not a hierarchy dump
---

## Explain it like I'm 10

Sometimes one resource belongs to another, like a customer's orders. You can show that by nesting the address, or keep addresses flat and filter instead. Each shape has trade-offs, and nesting must be checked on the server.

Think of finding a toy. "Toy box in Ana's room, second shelf, red car" is a nested address. "Red car number 17" is a flat one. Nested addresses show where things belong, but long chains are hard to use, and if you move the toy to Leo's room its address breaks.

Tiny example: /customers/5/orders lists customer 5's orders. /orders/42 is the one true address of order 42. If someone asks for /customers/5/orders/42 but order 42 belongs to customer 9, the server must say "not found", not hand it over.

A good rule of thumb is to nest only one level deep.

Words to know:
- **Nested URI**: a path that shows parent and child, like /customers/5/orders.
- **Flat URI**: a top-level path, often filtered, like /orders?customer=5.
- **Canonical URI**: the single official address of a resource.
- **One-level rule**: avoid nesting deeper than parent and child.
- **Authorization**: checking whether the caller may access this resource.

## Two shapes

```text
Nested:  GET /customers/42/orders/7/items/3
Flat:    GET /order-items/3            GET /orders?customer_id=42
```

**Nest when** the child cannot exist without the parent and is always accessed in its context
(composition): `/orders/7/items`, `/repos/{owner}/{repo}/issues/{number}` (GitHub: issue numbers are
only unique *within* a repo, so the parent is part of the identity).

**Stay flat when** the child has its own global identity and lifecycle, or is reached from several
parents: an order belongs to a customer *and* a store *and* a promotion. Nesting it under one parent
makes the others second-class.

Rules of thumb:
* **At most one level** of nesting for collections: `/customers/42/orders` to list, `/orders/7` to address.
* Every item has **one canonical URI**. Others are views or filters (`/customers/42/orders` ==
  `/orders?customer_id=42`).
* Deep nesting forces clients to know the whole ancestry (`/a/1/b/2/c/3`) just to fetch `c/3`, and every
  level must be validated.

## Nesting must be enforced

If you accept `/customers/42/orders/7`, you must check order 7 **belongs to** customer 42. Otherwise the
path *looks* scoped but is not, which is a BOLA vulnerability (module 9).

```python run
ORDERS = {7: {"id": 7, "customer_id": 42}, 8: {"id": 8, "customer_id": 99}}

def get_nested_naive(customer_id, order_id):
    o = ORDERS.get(order_id)
    return (200, o) if o else (404, None)

def get_nested_checked(customer_id, order_id):
    o = ORDERS.get(order_id)
    if not o or o["customer_id"] != customer_id:
        return 404, None                         # same answer as "does not exist": no leak
    return 200, o

print("naive  /customers/42/orders/8 ->", get_nested_naive(42, 8))
print("checked /customers/42/orders/8 ->", get_nested_checked(42, 8))
print("checked /customers/42/orders/7 ->", get_nested_checked(42, 7))
```

## In code

```python
# FastAPI: scope with a dependency, so every nested route gets the check
async def customer_order(customer_id: str, order_id: str, db=Depends(get_db)) -> Order:
    order = await db.get_order(order_id)
    if order is None or order.customer_id != customer_id:
        raise HTTPException(404)
    return order

@router.get("/customers/{customer_id}/orders/{order_id}")
async def read(order: Order = Depends(customer_order)): return order
```

## Exercise: nest or not?

For each relation `(child, parent, child_unique_only_within_parent, has_multiple_parents)` return
`"nested"` when the child's id is only unique within the parent, `"flat"` when it has multiple parents,
otherwise `"nested list + flat item"`. Print the URI templates for each choice as shown (use `SINGULAR` for `{x_id}` names and filter parameters).

```python exercise id=nest
SINGULAR = {"issues": "issue", "orders": "order", "addresses": "address", "repos": "repo", "customers": "customer"}

def decide(child, parent, local_id, multi_parent):
    # TODO return (choice, list_uri, item_uri)
    return ("?", "", "")

cases = [("issues", "repos", True, False), ("orders", "customers", False, True),
         ("addresses", "customers", False, False)]
for c in cases:
    print(*decide(*c))
```

```text expect id=nest
nested /repos/{id}/issues /repos/{id}/issues/{issue_id}
flat /orders?customer_id={id} /orders/{order_id}
nested list + flat item /customers/{id}/addresses /addresses/{address_id}
```

```python solution id=nest
SINGULAR = {"issues": "issue", "orders": "order", "addresses": "address", "repos": "repo", "customers": "customer"}

def decide(child, parent, local_id, multi_parent):
    item_param = "{" + SINGULAR[child] + "_id}"
    if local_id:
        return ("nested", f"/{parent}/{{id}}/{child}", f"/{parent}/{{id}}/{child}/{item_param}")
    if multi_parent:
        return ("flat", f"/{child}?{SINGULAR[parent]}_id={{id}}", f"/{child}/{item_param}")
    return ("nested list + flat item", f"/{parent}/{{id}}/{child}", f"/{child}/{item_param}")

cases = [("issues", "repos", True, False), ("orders", "customers", False, True),
         ("addresses", "customers", False, False)]
for c in cases:
    print(*decide(*c))
```

## Interview check

**Q: When do you nest resources?**
> When the child is owned by the parent (composition), cannot exist without it, or its identifier is only unique within the parent. Keep nesting to one level and give items a canonical URI.

**Q: What is wrong with `/customers/42/orders/7/items/3/discounts/1`?**
> Clients must know the full ancestry to address a leaf; every level must be validated; URIs break when relations change; and there are many aliases for the same resource. Flatten to `/discounts/1` or `/order-items/3/discounts`.

**Q: Does a nested URI give you authorization for free?**
> No. You must verify that the child belongs to the parent and that the caller may access the parent. Otherwise `/customers/42/orders/8` returns someone else's order.

**Q: How do you list orders for a customer if orders are flat?**
> Filter: `GET /orders?customer_id=42`. Optionally also expose `/customers/42/orders` as a convenience view, documented as equivalent.

**Q: How do you choose between `/me/orders` and `/users/{id}/orders`?**
> `/me` is a singleton alias for the authenticated user; it avoids clients needing their own ID and makes BOLA mistakes less likely for self-service endpoints. Admin tools still need `/users/{id}/...` with role checks.
