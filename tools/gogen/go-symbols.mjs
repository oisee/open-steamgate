// SPDX-License-Identifier: MIT
// Pure Go naming: no emitter, filesystem or provenance dependencies.
// @ts-check
/** @param {string} s @returns {string} */
export const typeName = (s) => {
  const name = String(s).toUpperCase().replace(/=>|~|-/g, "__").replace(/[^A-Z0-9_]/g, "_");
  return name.startsWith("_") ? `N${name}` : name;
};
/** The Go type names of the classes of the program being emitted. A static
 * method X=>M and a class X_M would both be X_M in Go ("redeclared in this
 * block", #539): the method's func then takes the suffix __M. Set by the
 * emitter for the whole program, so every caller of funcName afterwards
 * (unit, ADT unit, semantics) names the same func; a name that collides
 * with nothing is unchanged. @type {Set<string>} */
let CLASS_TYPES = new Set();
/** @param {Iterable<string>} names */
export const setClassTypes = (names) => { CLASS_TYPES = new Set([...names].map(typeName)); };
/** @param {string} cls @param {string} method @returns {string} */
export const funcName = (cls, method) => {
  const name = `${typeName(cls)}${cls.includes(":") ? "__OSD_METHOD__" : "_"}${typeName(method)}`;
  let free = name;
  while (CLASS_TYPES.has(free)) free = `${free}__M`;
  return free;
};
