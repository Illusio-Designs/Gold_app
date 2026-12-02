# Amrut Jewels - B2B Jewelry Platform

<div align="center">
  <img src="dashboard/src/assests/loginlogo.png" alt="Amrut Jewels Logo" width="200"/>
  
  <h3>🏆 Premium B2B Jewelry Management Platform</h3>
  
  [![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)](https://nodejs.org/)
  [![React Native](https://img.shields.io/badge/React%20Native-0.80.2-blue.svg)](https://reactnative.dev/)
  [![React](https://img.shields.io/badge/React-18.2.0-blue.svg)](https://reactjs.org/)
  [![MySQL](https://img.shields.io/badge/MySQL-8.0+-orange.svg)](https://mysql.com/)
  [![Firebase](https://img.shields.io/badge/Firebase-12.0.0-yellow.svg)](https://firebase.google.com/)
  [![License](https://img.shields.io/badge/License-ISC-blue.svg)](LICENSE)
</div>

---

A comprehensive B2B jewelry platform consisting of a React Native mobile app, React web dashboard, and Node.js backend API. This platform enables jewelry businesses to manage products, orders, and customer relationships efficiently with real-time updates and advanced features.

## 🎯 Platform Overview

**Amrut Jewels** is a sophisticated B2B jewelry management system designed for wholesale jewelry businesses. The platform provides a complete ecosystem for managing inventory, processing orders, and maintaining customer relationships through modern web and mobile technologies.

### 🌟 Key Capabilities
- **Real-time Inventory Management** - Live updates across all platforms
- **Advanced Order Processing** - Complete order lifecycle management
- **Customer Relationship Management** - Comprehensive customer data and interaction tracking
- **Multi-platform Access** - Native mobile app and web dashboard
- **Push Notifications** - Real-time alerts and updates
- **Image Processing** - Advanced product image management and optimization
- **Analytics & Reporting** - Business intelligence and performance metrics

## 🏗️ Project Architecture

```
Gold_app/
├── Backend/                 # Node.js API Server (Express + MySQL)
├── b2b/                     # React Native — B2B wholesale app
├── d2c/                     # React Native — D2C consumer app (in progress)
├── dashboard/               # React Web Dashboard (Admin Panel)
└── .github/workflows/       # CI/CD (backend deploy + Android test APK)
```

Both mobile apps share **one backend and one inventory**, so a unique piece
sold in either app is instantly unavailable in the other. The B2B app is for
approved wholesale businesses (quote/order); the D2C app is the consumer
storefront (prices + buy).

## 🚀 Features

### Mobile Apps (React Native)
- **User Authentication** - OTP-based login system
- **Product Catalog** - Browse and search jewelry products (public catalog)
- **Shopping Cart** - Add/remove items with real-time updates
- **Wishlist** - Save favourite pieces (device-local, persists across restarts)
- **Order Management** - Place and track orders
- **Custom Order** - Request a custom-made piece with reference photos
- **Approved-business gate** - Only approved businesses can place B2B orders
- **Modern UI** - Maroon/cream/gold theme, Glorify font, brand-colour shimmer
  loaders and micro-animations
- **Push Notifications** - Real-time notifications via Firebase
- **Real-time Updates** - Socket.io integration for live data
- **Offline Support** - AsyncStorage for local persistence

### Web Dashboard (React)
- **Admin Panel** - Complete management interface
- **Product Management** - Add, edit, and manage jewelry products
- **Order Processing** - Handle and track customer orders
- **User Management** - Manage customer accounts
- **Analytics Dashboard** - Sales and performance metrics
- **Media Gallery** - Upload and manage product images
- **Real-time Notifications** - Admin notification system

### Backend API (Node.js)
- **RESTful API** - Complete CRUD operations
- **Authentication** - JWT-based authentication system
- **Database Management** - MySQL with automated migrations
- **File Upload** - Cloudinary integration for image storage
- **Real-time Communication** - Socket.io for live updates
- **Push Notifications** - Firebase Cloud Messaging
- **PDF Generation** - Automated invoice and report generation
- **Image Processing** - Sharp library for image optimization

## 🛠️ Tech Stack

### Backend
- **Node.js** - Runtime environment
- **Express.js** - Web framework
- **MySQL** - Database
- **Socket.io** - Real-time communication
- **Firebase Admin** - Push notifications
- **Cloudinary** - Image storage and processing
- **JWT** - Authentication
- **Sharp** - Image processing
- **PDFKit** - PDF generation

### Mobile App
- **React Native** - Cross-platform mobile development
- **TypeScript** - Type safety
- **React Navigation** - Navigation
- **AsyncStorage** - Local storage
- **Firebase** - Push notifications
- **Socket.io Client** - Real-time updates
- **Axios** - HTTP client

### Web Dashboard
- **React** - Frontend framework
- **Vite** - Build tool
- **React Router** - Routing
- **Axios** - HTTP client
- **Socket.io Client** - Real-time updates
- **Lucide React** - Icons

## 📋 Prerequisites

- **Node.js** (v18 or higher)
- **npm** or **yarn**
- **MySQL** (v8.0 or higher)
- **React Native CLI** (for mobile development)
- **Android Studio** (for Android development)
- **Xcode** (for iOS development - macOS only)

## 🚀 Quick Start

### 1. Clone the Repository
```bash
git clone <repository-url>
cd Gold_app
```

### 2. Backend Setup
```bash
cd Backend
npm install
```

Create a `.env` file in the Backend directory:
```env
# Database Configuration
DB_HOST=localhost
DB_USER=your_mysql_username
DB_PASSWORD=your_mysql_password
DB_NAME=amrut_jewels
DB_PORT=3306

# Server Configuration
PORT=3001
HOST=0.0.0.0

# JWT Secret
JWT_SECRET=your_jwt_secret_key

# Firebase Configuration
FIREBASE_PROJECT_ID=your_firebase_project_id
FIREBASE_PRIVATE_KEY=your_firebase_private_key
FIREBASE_CLIENT_EMAIL=your_firebase_client_email

# Cloudinary Configuration
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

# Production URL
PRODUCTION_URL=https://api.amrutkumargovinddasllp.com
```

Initialize the database:
```bash
npm run setup
```

Start the backend server:
```bash
# Development
npm run dev

# Production
npm start
```

### 3. Mobile App Setup
```bash
cd b2b
npm install
```

For iOS (macOS only):
```bash
cd ios
bundle install
bundle exec pod install
cd ..
```

Start the Metro bundler:
```bash
npm start
```

Run the app:
```bash
# Android
npm run android

# iOS
npm run ios
```

### 4. Web Dashboard Setup
```bash
cd dashboard
npm install
```

Start the development server:
```bash
npm run dev
```

## 📱 Mobile App Configuration

### Android Setup
1. Ensure Android Studio is installed
2. Set up Android SDK and emulator
3. Enable USB debugging on your device
4. Run `npm run android`

### iOS Setup (macOS only)
1. Install Xcode from App Store
2. Install CocoaPods: `sudo gem install cocoapods`
3. Run `cd ios && pod install`
4. Run `npm run ios`

## 🔧 Environment Configuration

### Backend Environment Variables
- `DB_HOST` - MySQL host
- `DB_USER` - MySQL username
- `DB_PASSWORD` - MySQL password
- `DB_NAME` - Database name
- `JWT_SECRET` - JWT signing secret
- `FIREBASE_PROJECT_ID` - Firebase project ID
- `CLOUDINARY_CLOUD_NAME` - Cloudinary cloud name

### Mobile App Configuration
Update API endpoints in `src/services/Api.jsx`:
```javascript
const BASE_URL = 'http://your-backend-url:3001';
```

### Dashboard Configuration
Update API endpoints in `src/services/` files to match your backend URL.

## 📊 API Endpoints

### Authentication
- `POST /api/users/register` - User registration
- `POST /api/users/login` - User login
- `POST /api/users/verify-otp` - OTP verification

### Products
- `GET /api/products` - Get all products
- `POST /api/products` - Create product
- `PUT /api/products/:id` - Update product
- `DELETE /api/products/:id` - Delete product

Product records returned by the list, detail, category, SKU, search, and ERP
catalogue endpoints include an `images` array. Its entries are image references
in display order. The array is empty when the product has no images. The
`image` field contains the primary image for existing clients.

```json
{
  "id": 42,
  "image": "ring-front.webp",
  "images": ["ring-front.webp", "ring-side.webp"]
}
```

### Orders
- `GET /api/orders` - Get all orders
- `POST /api/orders` - Create order
- `PUT /api/orders/:id` - Update order status

### Cart
- `GET /api/cart/:userId` - Get user cart
- `POST /api/cart/add` - Add item to cart
- `DELETE /api/cart/remove` - Remove item from cart

## 🔐 Security Features

- JWT-based authentication
- CORS protection
- Input validation and sanitization
- Secure file upload handling
- Environment variable protection
- SQL injection prevention

## 📱 Push Notifications

The app supports push notifications through Firebase Cloud Messaging:
- Order updates
- Product notifications
- System announcements
- Real-time alerts

## 🚀 Deployment

### Backend Deployment
1. Set up production environment variables
2. Configure MySQL database
3. Set up Cloudinary account
4. Deploy to your preferred hosting service

### Mobile App Deployment
1. Generate signed APK for Android
2. Build for iOS App Store
3. Configure Firebase for production

### Dashboard Deployment
1. Build the production bundle: `npm run build`
2. Deploy to your web hosting service

## 🤖 CI/CD (GitHub Actions)

Workflows live in `.github/workflows/`:

| Workflow | File | Trigger | What it does |
|---|---|---|---|
| Backend deploy | `backend-deploy.yml` | push to `main` (Backend/**) | Deploys the API over FTPS |
| Android test APK | `android-build.yml` | push to `main` (b2b/**) or **Run workflow** | Builds an installable **release** APK of the B2B app and publishes it |
| Split branches | `sync-split-branches.yml` | push | Keeps the per-area branches in sync |

### 📦 Building & getting the B2B test APK

The `android-build.yml` workflow bundles the JS (Hermes, so no Metro server is
needed) and produces a standalone release APK.

**Trigger a build**
- Automatically: push changes under `b2b/**` to `main`, **or**
- Manually: GitHub → **Actions → “Android Build (test APK)” → Run workflow →**
  pick the branch → **Run** (use this to test a feature branch without merging).

**Download the APK** from the finished run:
- **Actions → the run → Artifacts → `amrut-test-apk`**, or
- the **GitHub Release** tagged `android-test-latest`.

**Install** the `.apk` on any Android device (enable “Install unknown apps”).
This test APK is signed with the **debug** keystore — fine for sideloading, but
**not** valid for the Play Store (see below).

### ERP stock import

Set `RG_API_URL` in the backend environment to the trusted stock endpoint. Use
`RG_ALLOWED_ORIGINS` (comma-separated) if admins need to select additional ERP
hosts and `RG_IMAGE_BASE_URL` if images use a separate host. On the cPanel
deployment, put the environment values in `BACKEND_ENV` so they persist across
deploys.

In **Dashboard → Settings → ERP stock connection**, enter the API key and
company ID, select **Save ERP settings**, and then select **Test saved connection**.
The check calls the ERP using the saved settings without changing inventory.
The saved key is encrypted using
`RG_SETTINGS_SECRET` or `JWT_SECRET` and the dashboard never receives the saved
key. Keep the encryption secret stable or re-enter the key after changing it.
An environment-provided `RG_API_KEY` is used until an admin saves a replacement.

From the backend application root in the cPanel terminal, using the Node
binary from the cPanel Node.js application, run the connection check and an
initial sync. Keep the environment values needed by cron in the backend
`.env`, which the runner loads from that directory.

```sh
/absolute/path/to/node scripts/syncErpStock.js --check
/absolute/path/to/node scripts/syncErpStock.js
```

After those commands succeed, add one recurring entry in **cPanel → Cron Jobs**.
This example runs every 15 minutes. Replace the paths with the application's
actual backend directory, Node binary, and a writable log outside the web root.

```cron
*/15 * * * * cd /absolute/path/to/Backend && /absolute/path/to/node scripts/syncErpStock.js >> /absolute/private/path/erp-stock-sync.log 2>&1
```

The first request sends `LastSyncDate` as `2026-07-28 09:00:00` by default.
Set `RG_INITIAL_SYNC_DATE` before the first run to use a different cutoff.
`RG_TIME_ZONE` defaults to `Asia/Kolkata` and is used to interpret ERP dates
with explicit offsets. Later runs reuse the last committed ERP update time
and replay its final second. An empty feed leaves inventory and the checkpoint
unchanged. A MySQL lock prevents simultaneous dashboard and cron imports.

The import updates products by ERP tag ID and categories by ERP group ID.
SKU conflicts are skipped, and existing product IDs are retained. Stock
changes apply only to products present in the incremental response. A later
response can restore pieces withdrawn by the ERP import. Locally sold or
reserved pieces retain their status. ERP photos are downloaded to the backend's
`uploads/products` directory, converted to WebP at no more than 100,000 bytes
each, and stored as filename arrays in the product record. The sync also
converts up to 50 older ERP proxy image records per run until they are migrated.
The deployment workflow excludes `uploads/`, so these files persist across
code deployments. If the ERP image download or compression fails for a new
product, the sync fails before advancing its checkpoint and can be retried.

## 🔐 App Signing & GitHub Actions Secrets

For a real Play Store release you need a private **upload keystore**. Keystores
and passwords must **never** live in the repo — they belong in GitHub Actions
**Secrets**.

### Add a secret
GitHub → repo → **Settings → Secrets and variables → Actions → New repository
secret**. Add:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | your `.keystore`/`.jks` file, base64-encoded (`base64 -w0 upload.keystore`) |
| `ANDROID_KEYSTORE_PASSWORD` | keystore (store) password |
| `ANDROID_KEY_ALIAS` | key alias |
| `ANDROID_KEY_PASSWORD` | key password |

The release job then decodes `ANDROID_KEYSTORE_BASE64` to a file at build time
and passes the passwords via `-P` Gradle properties from `${{ secrets.* }}` —
nothing sensitive is committed.

### ⚠️ Remove these from the repo (currently committed — should not be)
- `b2b/android/app/amrut-release-key.keystore`
- `d2c/android/app/amrut-release-key.keystore`
- The plaintext passwords in `b2b/android/gradle.properties`
  (`MYAPP_RELEASE_STORE_PASSWORD`, `MYAPP_RELEASE_KEY_PASSWORD`)

After removing them, **rotate the keystore password** (and regenerate the
upload key if this app hasn’t shipped yet), add the values as Actions secrets,
and keep `*.keystore` out of git via `.gitignore`. Because git keeps history,
purge the old files from history (e.g. `git filter-repo`) if the secrets must be
fully expunged.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📄 License

This project is licensed under the ISC License - see the [LICENSE](LICENSE) file for details.

## 👥 Team

- **Author**: Rishi Soni
- **Contact**: info@illusiodesigns.agency

## 🆘 Support

For support and questions:
- Create an issue in the repository
- Contact: info@illusiodesigns.agency

## 📈 Roadmap

- [x] Shared inventory across B2B & D2C
- [x] Wishlist
- [x] Custom order requests
- [x] Modern UI refresh (shimmer + micro-animations)
- [ ] D2C consumer app: live pricing (admin gold rate + making + GST)
- [ ] D2C: Razorpay online payments
- [ ] D2C: Sequel Logistics shipment integration (AWB + tracking)
- [ ] Coupons / discounts
- [ ] Account-synced wishlist
- [ ] Advanced analytics dashboard
- [ ] Payment gateway integration

---

**Note**: This platform now serves both a **B2B wholesale** app and a **D2C
consumer** app on a shared backend and inventory. Ensure proper configuration
of all environment variables, signing secrets, and third-party services before
deployment.
