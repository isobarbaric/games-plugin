import assert from "node:assert/strict";
import test from "node:test";
import { withParty } from "../room.mjs";

test("a changing roster cancels next-game selection and an empty result preserves the round", async () => {
  const room = new (withParty(class {}))();
  const notices = [];
  const client = {sessionId:"one",send:(_, value) => notices.push(value)};
  room.people.set("one", {});
  room.session = "original";
  let resolve;
  room.loadNext = count => {
    assert.equal(count, 1);
    return new Promise(done => { resolve = done; });
  };
  const loading = room.playNext(client, "original");
  await room.playNext(client, "original");
  room.people.set("two", {});
  resolve({id:"different",name:"New game",html:"<!doctype html>"});
  await loading;
  assert.match(notices.pop(), /room changed/);
  room.loadNext = async count => { assert.equal(count,2); return null; };
  await room.playNext(client, "original");
  assert.match(notices.pop(), /No other published game/);
  assert.equal(room.session, "original");
});
