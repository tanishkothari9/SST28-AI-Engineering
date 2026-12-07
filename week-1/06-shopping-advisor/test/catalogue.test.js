import { test } from "node:test";
import assert from "node:assert/strict";
import { products } from "../src/data.js";
import {
  calculateTotal,
  checkStock,
  filterProducts,
  lookupProduct,
  normalizeCategory,
  parseRamGB,
  searchProducts,
} from "../src/catalogue.js";

const names = (list) => list.map((p) => p.name);

test("catalogue matches the starter data", () => {
  assert.equal(products.length, 6);
  assert.deepEqual(products[3], { id: 4, name: "Dell Inspiron", category: "laptop", price: 60000, stock: 0, ram: "16GB" });
});

test("parseRamGB parses RAM strings and rejects missing or malformed values", () => {
  assert.equal(parseRamGB("16GB"), 16);
  assert.equal(parseRamGB("8gb"), 8);
  assert.equal(parseRamGB(" 32 GB "), 32);
  assert.equal(parseRamGB(undefined), null);
  assert.equal(parseRamGB("lots"), null);
  assert.equal(parseRamGB(16), null);
});

test("normalizeCategory accepts singular and plural forms", () => {
  assert.equal(normalizeCategory("Laptops"), "laptop");
  assert.equal(normalizeCategory("laptop"), "laptop");
  assert.equal(normalizeCategory("accessory"), normalizeCategory("accessories"));
  assert.equal(normalizeCategory(" ACCESSORIES "), "accessory");
});

test("search is case-insensitive and supports partial names", () => {
  assert.deepEqual(names(searchProducts("macbook")), ["MacBook Air"]);
  assert.deepEqual(names(searchProducts("asus")), ["ASUS Vivobook"]);
  assert.deepEqual(names(searchProducts("  DELL inspiron ")), ["Dell Inspiron"]);
  assert.deepEqual(names(searchProducts("Dell Inspiron 15 laptop")), ["Dell Inspiron"]);
});

test("search returns every partial match when several products match", () => {
  const result = names(searchProducts("o"));
  assert.ok(result.length > 1);
  assert.ok(result.includes("Lenovo IdeaPad") && result.includes("Logitech Mouse"));
});

test("search returns nothing for blank or unknown names", () => {
  assert.deepEqual(searchProducts(""), []);
  assert.deepEqual(searchProducts("iPhone 15"), []);
});

test("lookupProduct returns MacBook Air at INR 90000 and an explicit not-found result", () => {
  const found = lookupProduct("MacBook Air");
  assert.equal(found.found, true);
  assert.equal(found.products[0].price, 90000);
  assert.equal(found.products[0].currency, "INR");
  assert.equal(found.products[0].inStock, true);

  const missing = lookupProduct("Pixel Phone");
  assert.equal(missing.found, false);
  assert.match(missing.message, /No product/);
});

test("maxPrice is inclusive: laptops <= 60000 are Lenovo, ASUS and Dell", () => {
  const result = filterProducts({ category: "laptop", maxPrice: 60000 });
  assert.deepEqual(names(result), ["Lenovo IdeaPad", "ASUS Vivobook", "Dell Inspiron"]);
  for (const p of result) {
    assert.equal(typeof p.stock, "number");
    assert.equal(typeof p.inStock, "boolean");
  }
  assert.equal(result.find((p) => p.name === "Dell Inspiron").inStock, false);
});

test("maxPrice just below a price excludes it", () => {
  assert.deepEqual(names(filterProducts({ category: "laptops", maxPrice: 59999 })), ["Lenovo IdeaPad", "ASUS Vivobook"]);
});

test("minRamGB filters by numeric RAM capacity", () => {
  assert.deepEqual(names(filterProducts({ category: "laptop", minRamGB: 16 })), ["ASUS Vivobook", "MacBook Air", "Dell Inspiron"]);
  assert.deepEqual(names(filterProducts({ category: "laptop", minRamGB: 32 })), []);
});

test("minRamGB excludes accessories that have no RAM field", () => {
  assert.deepEqual(filterProducts({ category: "accessories", minRamGB: 1 }), []);
  assert.equal(filterProducts({ category: "accessory" }).length, 2);
});

test("ASUS Vivobook is the only in-stock 16GB laptop within INR 60000", () => {
  const matches = filterProducts({ category: "laptop", maxPrice: 60000, minRamGB: 16 });
  assert.deepEqual(names(matches), ["ASUS Vivobook", "Dell Inspiron"]);
  assert.deepEqual(names(matches.filter((p) => p.inStock)), ["ASUS Vivobook"]);
});

test("unknown category returns no products", () => {
  assert.deepEqual(filterProducts({ category: "phones" }), []);
});

test("checkStock reports Dell Inspiron as out of stock and ASUS as in stock", () => {
  const dell = checkStock("Dell Inspiron");
  assert.equal(dell.found, true);
  assert.equal(dell.products[0].stock, 0);
  assert.equal(dell.products[0].inStock, false);
  assert.match(dell.products[0].availability, /Out of stock/);

  const asus = checkStock("asus");
  assert.equal(asus.products[0].inStock, true);
  assert.equal(asus.products[0].stock, 5);

  assert.equal(checkStock("Surface Pro").found, false);
});

test("calculateTotal sums prices and checks an inclusive budget", () => {
  const result = calculateTotal({ productNames: ["ASUS Vivobook", "Logitech Mouse", "Mechanical Keyboard"], budget: 60000 });
  assert.equal(result.total, 60000);
  assert.equal(result.currency, "INR");
  assert.equal(result.withinBudget, true);
  assert.equal(result.remainingBudget, 0);
  assert.equal(result.overBudgetBy, 0);
  assert.equal(result.allInStock, true);
  assert.equal(result.complete, true);
});

test("calculateTotal flags over-budget and out-of-stock items", () => {
  const result = calculateTotal({ productNames: ["Dell Inspiron", "Logitech Mouse"], budget: 60000 });
  assert.equal(result.total, 61500);
  assert.equal(result.withinBudget, false);
  assert.equal(result.overBudgetBy, 1500);
  assert.deepEqual(result.outOfStockItems, ["Dell Inspiron"]);
  assert.equal(result.allInStock, false);
});

test("calculateTotal reports unknown and ambiguous names and works without a budget", () => {
  const result = calculateTotal({ productNames: ["Lenovo", "Lenovo", "Pixel", "o"] });
  assert.equal(result.total, 90000);
  assert.deepEqual(result.notFound, ["Pixel"]);
  assert.equal(result.ambiguous.length, 1);
  assert.equal(result.complete, false);
  assert.equal(result.withinBudget, null);
});
