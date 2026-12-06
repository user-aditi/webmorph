import {describe,expect,it} from "vitest";
import {trustedIpHeaders} from "../src/services/auth-ip";
describe("trustedIpHeaders",()=>{
 it("is empty unless a plain header name is configured",()=>{
  expect(trustedIpHeaders(undefined)).toEqual([]);
  expect(trustedIpHeaders("")).toEqual([]);
  expect(trustedIpHeaders("X-Forwarded-For")).toEqual(["x-forwarded-for"]);
  expect(trustedIpHeaders("x-forwarded-for, evil")).toEqual([]);
 });
});
