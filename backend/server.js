const express = require("express");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const userrouter = require("./routes/Userroutes");
const categoryrouter = require("./routes/Categoryroutes");
const productrouter = require("./routes/Productroutes");
const Bagroutes = require("./routes/Bagroutes");
const Wishlistroutes = require("./routes/Wishlistroutes");
const OrderRoutes = require("./routes/OrderRoutes");
const recentlyViewedRouter = require("./routes/RecentlyViewedRoutes");
const notificationRouter = require("./routes/NotificationRoutes");
const transactionRouter = require("./routes/TransactionRoutes");
const recommendationRouter = require("./routes/recommendationRoutes");
const notificationQueue = require("./utils/notificationQueue");
const { startCleanupScheduler } = require("./utils/cleanupHistory");
const cors = require('cors');
dotenv.config();
const app = express();
app.use(express.json());
app.use(cors({
  origin: '*', 
  credentials: true, 
}));
app.get("/", (req, res) => {
  res.send("✅ Myntra backend in working");
});
app.use("/user", userrouter);
app.use("/category", categoryrouter);
app.use("/product", productrouter);
app.use("/bag", Bagroutes);
app.use("/wishlist", Wishlistroutes);
app.use("/Order", OrderRoutes);
app.use("/recently-viewed", recentlyViewedRouter);
app.use("/notification", notificationRouter);
app.use("/transaction", transactionRouter);
app.use("/recommendations", recommendationRouter);
mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log("Mongodb connected");
    // Ensure all existing products have countInStock and isActive defined
    const Product = require("./models/Product");
    await Product.updateMany(
      { $or: [ { countInStock: { $exists: false } }, { isActive: { $exists: false } } ] },
      { $set: { countInStock: 10, isActive: true } }
    );
    console.log("Product database check/migration completed.");
    notificationQueue.startProcessor();
    startCleanupScheduler();
  })
  .catch((err) => console.log(err));

const PORT = process.env.PORT;
app.listen(PORT, () => console.log(`Server is running on port ${PORT}`));
