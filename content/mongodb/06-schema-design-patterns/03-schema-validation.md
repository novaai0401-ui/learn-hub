---
title: Schema validation with $jsonSchema
description: Enforcing structure at the server with validators, validationLevel and validationAction, and querying for non-conforming documents.
minutes: 10
objectives:
  - Write a $jsonSchema validator
  - Choose validationLevel and validationAction for a migration
  - Find existing documents that violate a schema
---

## Explain it like I'm 10

MongoDB lets documents differ, but you can still ask the server to check that new or changed documents follow rules, such as "age must be a number of at least 0".

**Picture it:** a school form office. They can reject a form with a missing name (error), or accept it but note a warning in a log (warn). They can check every form (strict) or only forms that were already correct before (moderate), so old messy forms are not suddenly blocked.

**Tiny example:** rules: name is text, age is a whole number of at least 18. Inserting age 15 is rejected. Before switching rules on, you search for existing documents that break them and fix those first.

**Words to know:**
- **$jsonSchema**: a standard way to describe allowed fields and types.
- **Validator**: the rules attached to a collection.
- **validationLevel**: strict checks all inserts and updates; moderate skips updates to already-invalid documents.
- **validationAction**: error rejects the write; warn allows it and logs.
- **Query operator use**: the same schema can be used in a find to list documents that break the rules.

```mongo setup
db.customers.insertMany([
  { _id: 1, name: "Ann", email: "ann@x.io", age: 31 },
  { _id: 2, name: "Bob", age: "twenty" },
  { _id: 3, email: "cid@x.io", age: 17 },
  { _id: 4, name: "Dee", email: "dee@x.io", age: 52 }
]);
```

## Flexible does not mean unvalidated

MongoDB can enforce a JSON Schema on inserts and updates:

```mongo
db.createCollection("customers", {
  validator: { $jsonSchema: {
    bsonType: "object",
    required: ["name", "email"],
    properties: {
      name:  { bsonType: "string", minLength: 1 },
      email: { bsonType: "string", pattern: "^.+@.+$" },
      age:   { bsonType: "int", minimum: 18 },
      status: { enum: ["active", "banned"] }
    },
    additionalProperties: true
  } },
  validationLevel: "strict",     // or "moderate": only validate docs that already conform
  validationAction: "error"      // or "warn": log violations, accept the write
})
// existing collection: db.runCommand({ collMod: "customers", validator: {...}, validationLevel: "moderate" })
```

* **strict**: every insert and update is validated.
* **moderate**: updates to documents that are *already invalid* are allowed, so you can roll a validator
  onto a collection with legacy data.
* **warn** vs **error**: `warn` writes to the log only. Start with `warn` + `moderate`, clean up, then switch to `error` + `strict`.
* Writes failing validation return error code 121 `DocumentValidationFailure` with details of the failing rule.

## Find violators before you enforce

`$jsonSchema` is also a **query operator**, so you can list documents that do not conform with `$nor`:

```mongo
db.customers.find({ $nor: [ { $jsonSchema: { required: ["name", "email"] } } ] })
```

The emulator does not evaluate `$jsonSchema`, so here is the same check spelled with plain operators:

```mongo run
db.customers.find({ $or: [ { name: { $exists: false } }, { email: { $exists: false } } ] }, { _id: 1 }).sort({ _id: 1 })
db.customers.find({ age: { $not: { $type: "number" } } }, { _id: 1 })
```

## Exercise: underage or malformed

Return the `_id`s of customers that are **either** missing `email` **or** have a numeric `age` below 18.
Sort by `_id`.

```mongo exercise id=violators
// TODO: $or of $exists and a range
```

```text expect id=violators
[
  {
    "_id": 2
  },
  {
    "_id": 3
  }
]
```

```mongo solution id=violators
db.customers.find({ $or: [ { email: { $exists: false } }, { age: { $type: "number", $lt: 18 } } ] }, { _id: 1 }).sort({ _id: 1 })
```

## Interview check

- **Does MongoDB support schemas?**
  > Yes: `$jsonSchema` validators enforced by the server on writes, configurable by level and action, plus ODM schemas (Mongoose) in the application.
- **How do you add validation to a collection with bad legacy data?**
  > `collMod` with `validationLevel: "moderate"` and `validationAction: "warn"`, find violators with a `$nor: [{ $jsonSchema }]` query, fix them, then tighten to strict/error.
- **Does validation run on existing documents when you add it?**
  > No, only on subsequent writes. Existing documents are untouched until they are updated.
- **Application-level vs database-level validation?**
  > Do both: app/ODM validation gives friendly errors; server validation guards against every other writer (scripts, other services, bugs).
