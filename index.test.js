const request = require("supertest");
const sqlite3 = require("sqlite3").verbose();
const { createApp } = require("./index");

let app;
let db;

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, (err) => (err ? reject(err) : resolve()));
  });
}

beforeAll(async () => {
  db = new sqlite3.Database(":memory:");
  await run(
    "CREATE TABLE products (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, price REAL)"
  );
  app = createApp(db);
});

beforeEach(async () => {
  await run("DELETE FROM products");
});

afterAll(() => new Promise((resolve, reject) => {
  db.close((err) => (err ? reject(err) : resolve()));
}));

describe("Products API", () => {
  test("POST /products should add a new product", async () => {
    const newProduct = { name: "Test Product", price: 123.45 };

    const response = await request(app)
      .post("/products")
      .send(newProduct)
      .set("Accept", "application/json");

    expect(response.status).toBe(201);
    expect(response.body).toHaveProperty("message", "Product added successfully.");
    expect(response.body).toHaveProperty("productId");
  });

  test("POST /products should return 400 for invalid data", async () => {
    const invalidProduct = { name: "" };

    const response = await request(app)
      .post("/products")
      .send(invalidProduct)
      .set("Accept", "application/json");

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty("error", "Invalid data format");
  });

  test("GET /products should return all products", async () => {
    // Add data in to table for a test
    await run("INSERT INTO products (name, price) VALUES (?, ?)", ["Product 1", 50.0]);
    await run("INSERT INTO products (name, price) VALUES (?, ?)", ["Product 2", 75.0]);
    await run("INSERT INTO products (name, price) VALUES (?, ?)", ["Bread", 75.0]);

    const response = await request(app).get("/products");

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
    expect(response.body.length).toBeGreaterThanOrEqual(3);
  });

  test("GET /products?name=bread should return all products", async () => {
    // Add data in to table for a test
    await run("INSERT INTO products (name, price) VALUES (?, ?)", ["Product 1", 50.0]);
    await run("INSERT INTO products (name, price) VALUES (?, ?)", ["Product 2", 75.0]);
    await run("INSERT INTO products (name, price) VALUES (?, ?)", ["Bread", 75.0]);

    const response = await request(app).get("/products?name=bread");

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
    expect(response.body.length).toBeGreaterThanOrEqual(1);
  });
});

describe("Product filters", () => {
  beforeEach(async () => {
    for (const [name, price] of [
      ["Green Tea", 10],
      ["Black Tea", 20],
      ["Coffee", 30],
      ["Free Sample", 0],
      ["100% Cocoa", 15.5],
    ]) {
      await run("INSERT INTO products (name, price) VALUES (?, ?)", [name, price]);
    }
  });

  test.each([
    [{}, ["Green Tea", "Black Tea", "Coffee", "Free Sample", "100% Cocoa"]],
    [{ name: " tEA " }, ["Green Tea", "Black Tea"]],
    [{ minPrice: 20 }, ["Black Tea", "Coffee"]],
    [{ maxPrice: 10 }, ["Green Tea", "Free Sample"]],
    [{ minPrice: 0, maxPrice: 0 }, ["Free Sample"]],
    [{ minPrice: 15.5, maxPrice: 15.5 }, ["100% Cocoa"]],
    [{ name: "tea", minPrice: 10, maxPrice: 20 }, ["Green Tea", "Black Tea"]],
    [{ name: "tea", minPrice: 15 }, ["Black Tea"]],
    [{ name: "missing" }, []],
    [{ name: "%" }, ["100% Cocoa"]],
    [{ name: "' OR 1=1 --" }, []],
  ])("filters %j", async (query, expected) => {
    const response = await request(app).get("/products").query(query);

    expect(response.status).toBe(200);
    expect(response.body.map((product) => product.name).sort()).toEqual(expected.sort());
  });

  test.each([
    { minPrice: "abc" },
    { maxPrice: "abc" },
    { minPrice: -1 },
    { maxPrice: -1 },
    { minPrice: "" },
    { maxPrice: " " },
    { minPrice: "Infinity" },
    { maxPrice: "NaN" },
    { minPrice: 30, maxPrice: 10 },
    { minPrice: [10, 20] },
    { name: ["Tea", "Coffee"] },
    { "name[value]": "Tea" },
  ])("rejects invalid filters %j", async (query) => {
    const response = await request(app).get("/products").query(query);

    expect(response.status).toBe(400);
    expect(response.body.error).toEqual(expect.any(String));
  });
});

describe("Home route", () => {
  test("GET / should return welcome message", async () => {
    const response = await request(app).get("/");

    expect(response.status).toBe(200);
    expect(response.text).toBe("Welcome to the Products API");
  });
});

describe("Contacts route", () => {
  test("GET /contact should return contact message", async () => {
    const response = await request(app).get("/contact");

    expect(response.status).toBe(200);
    expect(response.text).toBe("Contact us");
  });
});
