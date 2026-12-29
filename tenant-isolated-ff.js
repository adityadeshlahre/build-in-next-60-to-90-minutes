const crypto = require("node:crypto");

function matches(rule, attributes) {
  return Object.entries(rule.attributes ?? {}).every(
    ([key, value]) => attributes[key] === value,
  );
}

function bucket(tenantId, flagKey, userId) {
  const input = JSON.stringify([tenantId, flagKey, String(userId)]);
  const hash = crypto.createHash("sha256").update(input).digest();
  return hash.readUInt32BE(0) % 10000;
}

class FlagClient {
  constructor(tenantId) {
    this.tenantId = tenantId;
    this.version = -1;
    this.flags = new Map();
  }

  applySnapshot(snapshot) {
    if (snapshot.tenantId !== this.tenantId) {
      throw new Error("Tenant mismatch");
    }
    if (!Number.isSafeInteger(snapshot.version)) {
      throw new Error("Invalid snapshot version");
    }
    if (snapshot.version <= this.version) {
      return false;
    }
    const next = new Map();
    for (const flag of snapshot.flag) {
      if (typeof flag.key !== "string" || next.has(flag.key)) {
        throw new Error("Invalid or duplicate flag key");
      }
      for (const rule of flag.rules ?? []) {
        if (
          rule.rolloutPercent != null &&
          (typeof rule.rolloutPercent !== "number" ||
            !Number.isFinite(rule.rolloutPercent) ||
            rule.rolloutPercent < 0 ||
            rule.rolloutPercent > 100)
        ) {
          throw new Error("Invalid rollout percentage");
        }
      }
      next.set(flag.key, structuredClone(flag));
    }
    this.flags = next;
    this.version = snapshot.version;
    return true;
  }

  evaluate(flagKey, user, fallback) {
    const flag = this.flag.get(flagKey);
    if (!flag) return fallback;
    if (!flag.enabled) return flag.offValue;

    for (const rule of flag.rules ?? []) {
      if (!matches(rule, user.attributes ?? {})) continue;
      if (rule.rolloutPercent != null) {
        if (user.id == null) continue;
        if (
          bucket(this.tenantId, flagKey, user.id) >=
          rule.rolloutPercent * 100
        )
          continue;
      }
      return rule.value;
    }
    return flag.defaultValue;
  }
}

const client = new FlagClient("tenant-a");
client.applySnapshot({
  tenantId: "tenant-a",
  version: 1,
  flags: [
    {
      key: "new-checkout",
      enabled: true,
      offValue: false,
      defaultValue: false,
      rules: [
        { attributes: { plan: "enterprise" }, value: true },
        { attributes: { country: "IN" }, rolloutPercent: 25, value: true },
      ],
    },
  ],
});

console.log(
  client.evaluate(
    "new-checkout",
    {
      id: "user-42",
      attributes: { plan: "enterprise", country: "IN" },
    },
    false,
  ),
);

console.log(client.evaluate("unknown-flag", { id: "user-42" }, false));
