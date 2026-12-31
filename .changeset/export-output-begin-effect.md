---
'@codaco/network-exporters': major
---

**Breaking:** `begin` in the `Output` service is now an Effect, not a function that returns an Effect. Its type is `Effect.Effect<OutputHandle, OutputError>`.

- If you implement `Output`, remove the function around the Effect. For example, change `begin: () => Effect.sync(makeHandle)` to `begin: Effect.sync(makeHandle)`. Create the handle inside the Effect, because the pipeline runs `begin` once for each export and each export needs its own handle. `Effect.succeed(makeHandle())` would give every export the same handle.
- If you call `begin`, write `yield* output.begin`, not `yield* output.begin()`.

`makeZipOutput` takes the same arguments as before, so a host that uses only `makeZipOutput` to provide `Output` does not need to change.
