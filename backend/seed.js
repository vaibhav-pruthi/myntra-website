const dns = require("dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const mongoose = require("mongoose");
const Product = require("./models/Product");
const Category = require("./models/Category");
const productsData = require("./product.json");
const categoriesData = require("./category.json");
require("dotenv").config();

async function seed() {
  const uri = process.env.MONGO_URI || "mongodb://localhost:27017/myntra";
  console.log(`Connecting to MongoDB at: ${uri}`);
  await mongoose.connect(uri);
  console.log("Connected to MongoDB for seeding...");

  await Product.deleteMany({});
  await Category.deleteMany({});
  console.log("Cleared existing data.");

  // Define mapping from category index to product ID
  // Men -> Product 1 (White T-shirt) -> 680b6d18b233cd8deb9da59b
  // Women -> Product 3 (Summer Dress) -> 680b6dcfb233cd8deb9da59c
  // Kids -> Product 2 (Denim Jacket) -> 680b6debb233cd8deb9da59d
  // Beauty -> Product 4 (Sneakers) -> 680b6dfdb233cd8deb9da59e
  const idMapping = {
    1: "680b6d18b233cd8deb9da59b", // Casual White T-Shirt -> Men
    2: "680b6debb233cd8deb9da59d", // Denim Jacket -> Kids
    3: "680b6dcfb233cd8deb9da59c", // Summer Dress -> Women
    4: "680b6dfdb233cd8deb9da59e"  // Classic Sneakers -> Beauty
  };

  const productsToInsert = productsData.map(p => ({
    _id: new mongoose.Types.ObjectId(idMapping[p.id]),
    name: p.name,
    brand: p.brand,
    price: p.price,
    discount: p.discount,
    description: p.description,
    sizes: p.sizes,
    images: p.images,
    countInStock: p.countInStock !== undefined ? p.countInStock : 10,
    isActive: p.isActive !== undefined ? p.isActive : true
  }));

  const insertedProducts = await Product.insertMany(productsToInsert);
  console.log(`Inserted ${insertedProducts.length} products.`);

  const categoriesToInsert = categoriesData.map(c => ({
    name: c.name,
    subcategory: c.subcategory,
    image: c.image,
    productId: [new mongoose.Types.ObjectId(c.productId.$oid)]
  }));

  const insertedCategories = await Category.insertMany(categoriesToInsert);
  console.log(`Inserted ${insertedCategories.length} categories.`);

  await mongoose.disconnect();
  console.log("Database seeded successfully!");
}

seed().catch(err => {
  console.error("Seeding error:", err);
  process.exit(1);
});
