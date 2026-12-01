import {describe,it,expect} from "vitest";
import {setup,validateAction,applyAction,isGameOver} from "../src/logic.js";
describe("Bring It rules",()=>{
 it("rejects invalid input and spectators",()=>{
  const s=setup(["p"]);
  expect(validateAction(s,"other",{type:"step",dx:0,dy:0}).ok).toBe(false);
  expect(validateAction(s,"p",{type:"step",dx:Infinity,dy:0}).ok).toBe(false);
  expect(validateAction(s,"p",{type:"score",score:999999}).ok).toBe(false);
 });
 it("ends a standard round after 60 seconds without input",()=>{
  let s=setup(["p"]);for(let i=0;i<3601;i++)s=applyAction(s,"p",{type:"step",dx:0,dy:0});
  expect(isGameOver(s).over).toBe(true);
 });
 it("practice does not expire",()=>{
  let s=applyAction(setup(["p"]),"p",{type:"practice"});for(let i=0;i<4200;i++)s=applyAction(s,"p",{type:"step",dx:0,dy:0});
  expect(isGameOver(s).over).toBe(false);
 });
 it("does not mutate the previous state",()=>{
  const s=setup(["p"]),before=JSON.stringify(s);applyAction(s,"p",{type:"step",dx:1,dy:0});expect(JSON.stringify(s)).toBe(before);
 });
});
