# Environment Variables Guide

This document lists all required and optional environment variables for the Life Point Medical Centre EMR application.

---

## 📋 Required Environment Variables

### 🔴 Critical (Application won't work without these)

#### 1. Database Connection
```bash
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/database-name?retryWrites=true&w=majority
```
- **Purpose:** MongoDB connection string
- **Required:** Yes
- **Example:** `mongodb+srv://emr_admin:password123@cluster0.xxxxx.mongodb.net/lifepoint-emr?retryWrites=true&w=majority`
- **Where to get:** MongoDB Atlas dashboard → Connect → Connect your application
- **Note:** Replace `<username>`, `<password>`, and add database name

#### 2. Authentication Secret
```bash
NEXTAUTH_SECRET=your-secret-key-here
```
- **Purpose:** Secret key for JWT token signing and encryption
- **Required:** Yes
- **How to generate:**
  ```bash
  openssl rand -base64 32
  ```
- **Security:** Must be kept secret, never commit to git
- **Length:** Recommended 32+ characters

#### 3. Application URL
```bash
NEXTAUTH_URL=https://your-domain.com
```
- **Purpose:** Base URL for NextAuth callbacks and session cookies
- **Required:** Yes (or auto-detected in Replit)
- **Development:** `http://localhost:5000`
- **Production:** Your production domain (e.g., `https://your-app.replit.app`)
- **Note:** In Replit, can be auto-detected via `REPLIT_DEV_DOMAIN`

---

## 🟡 Important (Required for specific features)

### File Upload (Cloudinary)

#### 4. Cloudinary Cloud Name
```bash
CLOUDINARY_CLOUD_NAME=your-cloud-name
```
- **Purpose:** Cloudinary cloud name for file uploads
- **Required:** Yes (for file uploads)
- **Where to get:** Cloudinary Dashboard → Settings → Account Details

#### 5. Cloudinary API Key
```bash
CLOUDINARY_API_KEY=123456789012345
```
- **Purpose:** Cloudinary API key for authentication
- **Required:** Yes (for file uploads)
- **Where to get:** Cloudinary Dashboard → Settings → Security

#### 6. Cloudinary API Secret
```bash
CLOUDINARY_API_SECRET=your-api-secret-here
```
- **Purpose:** Cloudinary API secret for authentication
- **Required:** Yes (for file uploads)
- **Where to get:** Cloudinary Dashboard → Settings → Security
- **Security:** Keep secret, never expose publicly

**Note:** Without Cloudinary, file uploads (patient images, documents) will fail.

---

### Payment Processing (Paystack)

#### 7. Paystack Secret Key
```bash
PAYSTACK_SECRET_KEY=sk_test_xxxxxxxxxxxxx
```
- **Purpose:** Paystack secret key for payment processing
- **Required:** Yes (for payment processing)
- **Development:** Use test key (`sk_test_...`)
- **Production:** Use live key (`sk_live_...`)
- **Where to get:** Paystack Dashboard → Settings → API Keys & Webhooks

#### 8. Paystack Public Key
```bash
PAYSTACK_PUBLIC_KEY=pk_test_xxxxxxxxxxxxx
```
- **Purpose:** Paystack public key for payment initialization
- **Required:** Yes (for payment processing)
- **Development:** Use test key (`pk_test_...`)
- **Production:** Use live key (`pk_live_...`)
- **Where to get:** Paystack Dashboard → Settings → API Keys & Webhooks

**Note:** Without Paystack, payment processing will fail. You can use test keys for development.

---

## 🟢 Optional (Environment-specific)

### 9. Node Environment
```bash
NODE_ENV=production
```
- **Purpose:** Sets the application environment
- **Required:** No (defaults to development)
- **Values:** `development` | `production` | `test`
- **Default:** `development`
- **Note:** Set to `production` for production deployments

### 10. Allowed Origins (CORS)
```bash
ALLOWED_ORIGINS=https://your-app.replit.app,https://custom-domain.com
```
- **Purpose:** CORS allowed origins for production
- **Required:** Yes in production, optional in development
- **Development:** Not needed (allows all origins)
- **Production:** **CRITICAL** - Must be set
- **Format:** Comma-separated list of URLs
- **Example:** `https://your-app.replit.app,https://www.yourdomain.com`
- **Security:** Prevents unauthorized cross-origin requests

**⚠️ CRITICAL:** If not set in production, authenticated requests from frontend will fail!

### 11. Replit Dev Domain (Auto-detection)
```bash
REPLIT_DEV_DOMAIN=your-app.replit.dev
```
- **Purpose:** Auto-detects NEXTAUTH_URL in Replit development
- **Required:** No (only for Replit)
- **Note:** If set and NEXTAUTH_URL is not set, automatically sets NEXTAUTH_URL

---

## 📝 Complete .env.local Example

Create a `.env.local` file in the root directory:

```bash
# ============================================
# CRITICAL - Required for application to run
# ============================================

# MongoDB Connection
MONGODB_URI=mongodb+srv://username:password@cluster0.xxxxx.mongodb.net/lifepoint-emr?retryWrites=true&w=majority

# NextAuth Configuration
NEXTAUTH_SECRET=your-generated-secret-key-here-min-32-chars
NEXTAUTH_URL=http://localhost:5000

# ============================================
# IMPORTANT - Required for specific features
# ============================================

# Cloudinary (File Uploads)
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=123456789012345
CLOUDINARY_API_SECRET=your-api-secret-here

# Paystack (Payment Processing)
PAYSTACK_SECRET_KEY=sk_test_xxxxxxxxxxxxx
PAYSTACK_PUBLIC_KEY=pk_test_xxxxxxxxxxxxx

# ============================================
# OPTIONAL - Environment-specific
# ============================================

# Node Environment
NODE_ENV=development

# CORS (Production only)
# ALLOWED_ORIGINS=https://your-app.replit.app

# Replit Auto-detection (Replit only)
# REPLIT_DEV_DOMAIN=your-app.replit.dev
```

---

## 🔐 Security Best Practices

### 1. Never Commit Secrets
- Add `.env.local` to `.gitignore`
- Never commit environment variables to version control
- Use environment variable management in deployment platforms

### 2. Generate Strong Secrets
```bash
# Generate NEXTAUTH_SECRET
openssl rand -base64 32

# Or use Node.js
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

### 3. Use Different Values for Different Environments
- **Development:** Use test API keys and local database
- **Staging:** Use test API keys and staging database
- **Production:** Use live API keys and production database

### 4. Rotate Secrets Regularly
- Change `NEXTAUTH_SECRET` periodically
- Rotate API keys if compromised
- Update database passwords regularly

---

## 🚀 Setup Instructions by Platform

### Local Development

1. **Create `.env.local` file:**
   ```bash
   cp .env.example .env.local  # If .env.example exists
   # Or create manually
   ```

2. **Fill in required variables:**
   - Get MongoDB URI from MongoDB Atlas
   - Generate NEXTAUTH_SECRET
   - Set NEXTAUTH_URL to `http://localhost:5000`
   - Add Cloudinary credentials (optional for file uploads)
   - Add Paystack test keys (optional for payments)

3. **Start development server:**
   ```bash
   npm run dev
   ```

### Replit Deployment

1. **Go to Secrets (Tools → Secrets):**
   - Add all required environment variables
   - Use Replit's secret management

2. **For Replit, you can use:**
   ```bash
   REPLIT_DEV_DOMAIN=your-app.replit.dev
   ```
   This auto-detects NEXTAUTH_URL

3. **Production on Replit:**
   - Set `NODE_ENV=production`
   - Set `ALLOWED_ORIGINS` to your Replit domain
   - Use production API keys

### Vercel Deployment

1. **Go to Project Settings → Environment Variables**
2. **Add all required variables**
3. **Set environment-specific values:**
   - Development: Test keys
   - Preview: Test keys
   - Production: Live keys

### Docker Deployment

1. **Create `.env` file or use environment variables**
2. **In docker-compose.yml:**
   ```yaml
   environment:
     - MONGODB_URI=${MONGODB_URI}
     - NEXTAUTH_SECRET=${NEXTAUTH_SECRET}
     # ... etc
   ```

---

## ✅ Verification Checklist

After setting up environment variables, verify:

- [ ] `MONGODB_URI` is set and valid
- [ ] `NEXTAUTH_SECRET` is set (32+ characters)
- [ ] `NEXTAUTH_URL` matches your application URL
- [ ] `CLOUDINARY_*` variables set (if using file uploads)
- [ ] `PAYSTACK_*` variables set (if using payments)
- [ ] `ALLOWED_ORIGINS` set in production
- [ ] `.env.local` is in `.gitignore`
- [ ] No secrets committed to git

---

## 🐛 Troubleshooting

### Application won't start
- **Check:** `MONGODB_URI` is set and valid
- **Check:** `NEXTAUTH_SECRET` is set
- **Check:** `NEXTAUTH_URL` matches your domain

### Authentication fails
- **Check:** `NEXTAUTH_SECRET` is set correctly
- **Check:** `NEXTAUTH_URL` matches the domain you're accessing
- **Check:** In production, `ALLOWED_ORIGINS` includes your domain

### File uploads fail
- **Check:** All `CLOUDINARY_*` variables are set
- **Check:** Cloudinary credentials are valid
- **Check:** Cloudinary account is active

### Payments fail
- **Check:** `PAYSTACK_SECRET_KEY` and `PAYSTACK_PUBLIC_KEY` are set
- **Check:** Using correct keys (test vs live)
- **Check:** Paystack account is active

### CORS errors in production
- **Check:** `ALLOWED_ORIGINS` is set
- **Check:** Your domain is included in `ALLOWED_ORIGINS`
- **Check:** Format is correct (comma-separated, no spaces)

---

## 📚 Additional Resources

- **MongoDB Atlas Setup:** See `MONGODB_SETUP.md`
- **Deployment Guide:** See `DEPLOYMENT_GUIDE.md`
- **Production Readiness:** See `PRODUCTION_READINESS_CHECKLIST.md`

---

## 🔄 Environment Variable Reference Table

| Variable | Required | Default | Purpose |
|----------|----------|---------|---------|
| `MONGODB_URI` | ✅ Yes | None | Database connection |
| `NEXTAUTH_SECRET` | ✅ Yes | None | Auth token signing |
| `NEXTAUTH_URL` | ✅ Yes* | Auto-detected | Auth callback URL |
| `CLOUDINARY_CLOUD_NAME` | ⚠️ For uploads | None | File upload service |
| `CLOUDINARY_API_KEY` | ⚠️ For uploads | None | Cloudinary auth |
| `CLOUDINARY_API_SECRET` | ⚠️ For uploads | None | Cloudinary auth |
| `PAYSTACK_SECRET_KEY` | ⚠️ For payments | None | Payment processing |
| `PAYSTACK_PUBLIC_KEY` | ⚠️ For payments | None | Payment initialization |
| `NODE_ENV` | ❌ No | `development` | Environment mode |
| `ALLOWED_ORIGINS` | ⚠️ Production | None | CORS configuration |
| `REPLIT_DEV_DOMAIN` | ❌ No | None | Replit auto-detection |

*Auto-detected in Replit if `REPLIT_DEV_DOMAIN` is set

---

**Last Updated:** December 2024

