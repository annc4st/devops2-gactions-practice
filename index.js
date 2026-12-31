const express = require("express");
const bodyParser = require("body-parser");
const sqlite3 = require("sqlite3").verbose();
const cors = require("cors");
require("dotenv").config();

//Cnfigure ports
const args = process.argv;
const p_index = args.indexOf("--p");
const cp_index = args.indexOf("--cp");
const PORT = p_index !== -1 ? args[p_index + 1] : process.env.PORT || 5000;
const CLIENT_PORT =
  cp_index !== -1 ? args[cp_index + 1] : process.env.CLIENT_PORT || 3000;

function createApp(db) {
  const app = express();
  app.use(
    cors({
      origin: `http://localhost:${CLIENT_PORT}`,
      methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    })
  );

  app.use(express.json());
  app.use(bodyParser.urlencoded({ extended: true }));

  // CREATE
  app.post("/products", (req, res) => {
    const { name, price } = req.body;
    if (!name || price === undefined) {
      res.status(400).json({ error: "Invalid data format" });
      return;
    }

    const sql = `INSERT INTO products (name,  price) VALUES (?, ?)`;
    db.run(sql, [name, price], function (err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.status(201).json({
        message: "Product added successfully.",
        productId: this.lastID,
      });
    });
  });
  // home route
  app.get("/", (req, res) => {

    res.send("Welcome to the Products API");
  });

  // READ all
  app.get("/products", (req, res) => {
    const { name, minPrice, maxPrice } = req.query;
    const conditions = [];
    const params = [];

    if (name !== undefined) {
      if (typeof name !== "string") {
        return res.status(400).json({ error: "name must be a string" });
      }
      conditions.push("instr(lower(name), lower(?)) > 0");
      params.push(name.trim());
    }

    for (const [key, value, operator] of [
      ["minPrice", minPrice, ">="],
      ["maxPrice", maxPrice, "<="],
    ]) {
      if (value === undefined) continue;
      if (
        typeof value !== "string" ||
        value.trim() === "" ||
        !Number.isFinite(Number(value)) ||
        Number(value) < 0
      ) {
        return res.status(400).json({
          error: `${key} must be a non-negative number`,
        });
      }
      conditions.push(`price ${operator} ?`);
      params.push(Number(value));
    }

    if (
      minPrice !== undefined &&
      maxPrice !== undefined &&
      Number(minPrice) > Number(maxPrice)
    ) {
      return res.status(400).json({ error: "minPrice must not exceed maxPrice" });
    }

    const where = conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
    const sql = `SELECT * FROM products${where}`;
    db.all(sql, params, (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json(rows);
    });
  });

  // READ once
  app.get("/products/:id", (req, res) => {
    const id = req.params.id;
    const sql = `SELECT * FROM products WHERE id = ? `;
    db.get(sql, id, (err, row) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (!row) {
        res.status(404).json({ error: "Product not found" });
        return;
      }
      res.json(row);
    });
  });

  // UPDATE
  app.patch("/products/:id", (req, res) => {
    const id = req.params.id;
    const selectSqlGet = "SELECT name, price FROM products WHERE id = ?";
    db.get(selectSqlGet, [id], (err, row) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (!row) {
        res.status(404).json({ error: "Product not found" });
        return;
      }
      const name = req.body.name || row.name;
      const price = req.body.price || row.price;
      const sqlWrite = `UPDATE products SET name = ?, price = ? WHERE id = ?`;
      db.run(sqlWrite, [name, price, id], function (err) {
        if (err) {
          res.status(500).json({ error: err.message });
          return;
        }
        res.json({
          message: "Product updated successfully.",
        });
      });
    });
  });

  // DELETE
  app.delete("/products/:id", (req, res) => {
    const id = req.params.id;
    const sql = `DELETE FROM products WHERE id = ?`;
    db.run(sql, id, function (err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (this.changes === 0) {
        res.status(404).json({ error: "Product not found" });
        return;
      }
      res.json({
        message: "Product deleted successfully.",
      });
    });
  });

  //  contact route
  app.get("/contact", (req, res) => {

    res.send("Contact us");
  });

  return app;
}

module.exports = { createApp };

if (require.main === module) {
  const db = new sqlite3.Database("softserve.db", (err) => {
    if (err) {
      console.error(err.message);
      process.exitCode = 1;
      return;
    }
    console.log("Connected to database.");
    const app = createApp(db);
    app.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });
  });
}
