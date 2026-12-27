const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_uid_001";
const BOB_UID = "bob_uid_002";
const [emulatorHost, emulatorPortStr] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085").split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

function validUserPayload(uid, username, handle, now) {
  return {
    userId: uid,
    username,
    handle,
    email: `${username.toLowerCase()}@example.com`,
    primaryCurrency: "EUR",
    balances: { EUR: 2420.75, USD: 540.0, CZK: 12500.0, GBP: 210.0, PLN: 980.0 },
    startingBalanceConfigured: true,
    monthlyLimitEur: 2000.0,
    notificationsEnabled: true,
    darkModeEnabled: true,
    biometricLockEnabled: false,
    hideBalancesDefault: false,
    language: "EN",
    createdAt: now,
    updatedAt: now,
  };
}

function validCardPayload(uid, now) {
  return {
    userId: uid,
    label: "Aurora Black",
    holderName: "ALICE NOVA",
    maskedNumber: "DEMO •••• 4821",
    demoNumber: "0000 0042 8810 4821",
    expiry: "12/29",
    demoCvv: "042",
    colorTheme: "AURORA",
    currency: "EUR",
    frozen: false,
    spendingLimit: 1500.0,
    spentThisMonth: 185.5,
    cardKind: "DEMO",
    createdAt: now,
    updatedAt: now,
  };
}

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules, host: emulatorHost, port: emulatorPort },
  });
});

after(async () => {
  if (testEnv) await testEnv.cleanup();
});

beforeEach(async () => {
  if (testEnv) await testEnv.clearFirestore();
});

test("Unauthenticated users are denied all wallet access", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const now = new Date(Date.now() - 2000);
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).get());
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).set(validUserPayload(ALICE_UID, "Alice", "@alice", now)));
  await assertFails(unauthDb.collection("directory").where("discoverable", "==", true).limit(10).get());
});

test("Owner can create/update wallet; cross-user read/write blocked", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const now = new Date(Date.now() - 5000);

  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).set(validUserPayload(ALICE_UID, "Alice", "@alice", now)));
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).update({
    balances: { EUR: 2500.0, USD: 540.0, CZK: 12500.0, GBP: 210.0, PLN: 980.0 },
    updatedAt: new Date(Date.now() - 1000),
  }));

  // Bob cannot read or mutate Alice's wallet
  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());
  await assertFails(bobDb.collection("users").doc(ALICE_UID).update({ username: "Hijacked", updatedAt: new Date(Date.now() - 1000) }));

  // Future timestamp rejected
  await assertFails(aliceDb.collection("users").doc(ALICE_UID).update({
    username: "AliceFuture",
    updatedAt: new Date(Date.now() + 60000),
  }));

  // Ghost field rejected
  await assertFails(aliceDb.collection("users").doc(ALICE_UID).update({
    isAdmin: true,
    updatedAt: new Date(Date.now() - 1000),
  }));

  // List on /users denied
  await assertFails(aliceDb.collection("users").get());
});

test("Virtual DEMO cards: owner CRUD works, credential mutation & non-DEMO rejected", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const now = new Date(Date.now() - 5000);

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("cards").doc("card_1").set(validCardPayload(ALICE_UID, now))
  );
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("cards").get()
  );
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("cards").doc("card_1").update({
      label: "Obsidian Daily",
      frozen: true,
      updatedAt: new Date(Date.now() - 1000),
    })
  );
  // Cannot mutate demoNumber
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("cards").doc("card_1").update({
      demoNumber: "4111 1111 1111 1111",
      updatedAt: new Date(Date.now() - 1000),
    })
  );
  // Cannot create non-DEMO card
  const badCard = { ...validCardPayload(ALICE_UID, now), cardKind: "LIVE" };
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("cards").doc("card_bad").set(badCard)
  );
  // Bob denied
  await assertFails(bobDb.collection("users").doc(ALICE_UID).collection("cards").get());
});

test("Transactions are immutable after creation and scoped to owner", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const now = new Date(Date.now() - 5000);

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("transactions").doc("tx_1").set({
      userId: ALICE_UID,
      title: "Starbucks",
      subtitle: "Coffee & Bakery",
      category: "FOOD",
      txType: "EXPENSE",
      amount: 5.4,
      currency: "EUR",
      eurEquivalent: 5.4,
      merchant: "Starbucks",
      status: "COMPLETED",
      createdAt: now,
      updatedAt: now,
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("transactions").doc("tx_1").update({
      amount: 0.01,
      updatedAt: new Date(Date.now() - 1000),
    })
  );
  // @DocumentId `id` field must be rejected
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("transactions").doc("tx_2").set({
      id: "tx_2",
      userId: ALICE_UID,
      title: "Invalid",
      category: "OTHER",
      txType: "EXPENSE",
      amount: 10.0,
      currency: "EUR",
      eurEquivalent: 10.0,
      status: "COMPLETED",
      createdAt: now,
      updatedAt: now,
    })
  );
});

test("Directory search enforces discoverable filter and query limit", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const now = new Date(Date.now() - 3000);

  await assertSucceeds(aliceDb.collection("directory").doc(ALICE_UID).set({
    userId: ALICE_UID,
    username: "Alice",
    handle: "@alice",
    avatarSeed: "violet",
    discoverable: true,
    updatedAt: now,
  }));
  await assertSucceeds(bobDb.collection("directory").where("discoverable", "==", true).limit(25).get());
  await assertFails(bobDb.collection("directory").get());
  await assertFails(bobDb.collection("directory").where("discoverable", "==", true).limit(100).get());
});

test("Peer transfers: sender creates PENDING, recipient claims once, terminal locked", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const carolDb = testEnv.authenticatedContext("carol_uid_003").firestore();
  const now = new Date(Date.now() - 4000);

  await assertSucceeds(aliceDb.collection("transfers").doc("tr_1").set({
    senderUid: ALICE_UID,
    senderName: "Alice",
    senderHandle: "@alice",
    recipientUid: BOB_UID,
    recipientName: "Bob",
    recipientHandle: "@bob",
    amount: 75.0,
    currency: "EUR",
    note: "Dinner split",
    status: "PENDING",
    createdAt: now,
    updatedAt: now,
  }));

  // Filtered queries match client code
  await assertSucceeds(aliceDb.collection("transfers").where("senderUid", "==", ALICE_UID).get());
  await assertSucceeds(bobDb.collection("transfers").where("recipientUid", "==", BOB_UID).get());

  // Unrelated third party cannot read transfer
  await assertFails(carolDb.collection("transfers").doc("tr_1").get());

  // Sender cannot claim their own transfer
  await assertFails(aliceDb.collection("transfers").doc("tr_1").update({
    status: "CLAIMED",
    updatedAt: new Date(Date.now() - 1000),
  }));

  // Recipient claims PENDING -> CLAIMED
  await assertSucceeds(bobDb.collection("transfers").doc("tr_1").update({
    status: "CLAIMED",
    updatedAt: new Date(Date.now() - 1000),
  }));

  // Terminal state lock prevents reverting CLAIMED
  await assertFails(bobDb.collection("transfers").doc("tr_1").update({
    status: "PENDING",
    updatedAt: new Date(Date.now() - 500),
  }));
});
