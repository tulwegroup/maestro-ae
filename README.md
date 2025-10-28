# Maestro Backend API

AI-powered life automation platform for UAE residents.

## Overview

Maestro is a comprehensive backend API that integrates with UAE government services, crypto exchanges, and payment providers to automate life tasks for residents. The platform uses AI to scan for pending tasks, process payments, and handle bureaucratic procedures automatically.

## Features

### 🔐 Authentication & Security
- JWT-based authentication
- Encrypted sensitive data storage
- Rate limiting and request validation
- Security audit logging

### 💰 Financial Services
- **Crypto Integration**: Rain API for cryptocurrency management
- **Payment Processing**: Wio API for AED payments and AANI transfers
- **Multi-currency Support**: Convert crypto to fiat automatically
- **Transaction Management**: Complete payment lifecycle tracking

### 🏛️ Government Services
- **RTA**: Traffic fines, license renewal, vehicle registration
- **DEWA**: Utility bill payments and consumption tracking
- **Police**: Crime reporting and certificate requests
- **ICP**: Emirates ID renewal and appointment booking

### 🤖 AI-Powered Automation
- **Smart Scanning**: Automatically detect pending tasks across services
- **Journey Management**: Orchestrate complex multi-step processes
- **Task Execution**: Queue and process tasks with retry logic
- **Intelligent Notifications**: Timely alerts and status updates

### 📊 Monitoring & Analytics
- **Real-time Logging**: Winston-based structured logging
- **Health Checks**: Comprehensive service monitoring
- **Performance Metrics**: Request timing and success rates
- **Error Tracking**: Detailed error reporting and alerting

## Tech Stack

- **Runtime**: Node.js 20.x
- **Framework**: Express.js 4.x
- **Database**: PostgreSQL 15 with Sequelize ORM
- **Cache**: Redis for session management and rate limiting
- **Authentication**: JWT with bcrypt password hashing
- **Logging**: Winston with daily rotation
- **Process Management**: PM2 for production deployment
- **Containerization**: Docker with multi-stage builds

## Quick Start

### Prerequisites

- Node.js 20.x or higher
- PostgreSQL 15.x
- Redis 7.x
- Docker & Docker Compose (optional)

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/tulwegroup/maestro-ae.git
   cd maestro-backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Set up the database**
   ```bash
   # Create database
   createdb maestro_dev
   
   # Run migrations (when available)
   npm run db:migrate
   ```

### Running with Docker

1. **Development environment**
   ```bash
   docker-compose up -d
   ```

2. **Production environment**
   ```bash
   docker-compose -f docker-compose.prod.yml up -d
   ```

### Running Locally

1. **Start the API server**
   ```bash
   npm run dev
   ```

2. **Start worker processes**
   ```bash
   # Start all workers
   npm run worker
   
   # Start specific worker
   WORKER_TYPE=scanner npm run worker
   WORKER_TYPE=notifications npm run worker
   ```

## API Documentation

### Base URL
```
Development: http://localhost:3000
Production: https://api.maestro.ae
```

### Authentication

All protected endpoints require a JWT token:

```http
Authorization: Bearer <your-jwt-token>
```

### Core Endpoints

#### Health Check
```http
GET /health
```

#### API Documentation
```http
GET /api
```

#### Vault (Crypto Management)
```http
GET    /api/vault/balance          # Get crypto balances
POST   /api/vault/deposit-address  # Create deposit address
POST   /api/vault/convert          # Convert crypto to AED
POST   /api/vault/withdraw         # Withdraw crypto
GET    /api/vault/portfolio         # Get portfolio summary
GET    /api/vault/transactions     # Get transaction history
```

#### Payments
```http
POST   /api/payments/create         # Create payment intent
POST   /api/payments/process        # Process payment
POST   /api/payments/card           # Pay with card
POST   /api/payments/aani           # Pay with AANI
GET    /api/payments/:id/status     # Get payment status
POST   /api/payments/payout         # Create payout
GET    /api/payments/history        # Get payment history
```

#### Journeys (Automation Workflows)
```http
GET    /api/journeys                # List user journeys
POST   /api/journeys                # Create new journey
GET    /api/journeys/:id            # Get journey details
PUT    /api/journeys/:id            # Update journey
POST   /api/journeys/:id/start      # Start journey processing
POST   /api/journeys/:id/cancel     # Cancel journey
POST   /api/journeys/:id/retry      # Retry failed journey
GET    /api/journeys/:id/tasks      # Get journey tasks
```

#### Government Services
```http
POST   /api/government/scan         # Scan all services for tasks
POST   /api/government/rta/pay-fine # Pay RTA fine
POST   /api/government/dewa/pay-bill # Pay DEWA bill
POST   /api/government/police/report-crime # Report crime
POST   /api/government/icp/renew-emirates-id # Renew ID
```

#### Webhooks
```http
POST   /api/webhooks/rain           # Rain crypto webhooks
POST   /api/webhooks/wio            # Wio payment webhooks
```

## Environment Variables

### Required Variables

```bash
# Server
NODE_ENV=development
PORT=3000

# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=maestro_dev
DB_USER=maestro
DB_PASSWORD=your_password

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# JWT
JWT_SECRET=your_super_secret_key
JWT_EXPIRES_IN=7d

# External APIs
RAIN_API_KEY=your_rain_api_key
RAIN_API_SECRET=your_rain_api_secret
WIO_API_KEY=your_wio_api_key
WIO_API_SECRET=your_wio_api_key
WIO_MERCHANT_ID=your_merchant_id

# Notifications
SENDGRID_API_KEY=your_sendgrid_key
FROM_EMAIL=noreply@maestro.ae

# Encryption
ENCRYPTION_KEY=your_32_char_encryption_key
```

### Optional Variables

```bash
# Government APIs
RTA_API_KEY=your_rta_api_key
DEWA_API_KEY=your_dewa_api_key
POLICE_API_KEY=your_police_api_key

# Logging
LOG_LEVEL=info

# Worker Configuration
WORKER_TYPE=all
```

## Architecture

### Project Structure

```
src/
├── api/
│   ├── routes/          # API route handlers
│   └── middleware/      # Express middleware
├── services/            # Business logic services
│   ├── crypto/         # Crypto exchange integrations
│   ├── payments/       # Payment processing
│   ├── government/     # Government service APIs
│   └── notifications/  # Email/SMS services
├── workers/            # Background job processors
├── models/             # Database models
├── config/             # Configuration files
├── utils/              # Utility functions
├── server.js           # Main API server
└── worker.js           # Worker process manager
```

### Database Schema

The application uses PostgreSQL with the following main entities:

- **Users**: User accounts and authentication
- **Journeys**: Automation workflows with multiple steps
- **Tasks**: Individual steps within journeys
- **Transactions**: Financial transactions and payments

### Worker Processes

The system runs multiple worker processes:

- **Scanner Worker**: Scans government services for new tasks
- **Notifications Worker**: Sends email/SMS notifications
- **Task Processor**: Executes journey tasks

## Development

### Running Tests

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run specific test file
npm test -- tests/unit/services.test.js
```

### Code Quality

```bash
# Lint code
npm run lint

# Format code
npm run format

# Type checking
npm run type-check
```

### Database Management

```bash
# Create migration
npx sequelize-cli migration:generate --name create_new_table

# Run migrations
npm run db:migrate

# Seed database
npm run db:seed

# Reset database
npm run db:reset
```

## Deployment

### Production Deployment

1. **Build Docker image**
   ```bash
   docker build -t maestro-backend:latest .
   ```

2. **Deploy with Docker Compose**
   ```bash
   docker-compose -f docker-compose.prod.yml up -d
   ```

3. **Set up SSL certificates**
   ```bash
   # Place certificates in nginx/ssl/
   cp your-cert.pem nginx/ssl/
   cp your-key.pem nginx/ssl/
   ```

### Environment-Specific Configurations

- **Development**: Local database, verbose logging
- **Staging**: Production-like environment for testing
- **Production**: Optimized for performance and security

## Monitoring

### Health Checks

- **API Health**: `GET /health`
- **Database Health**: Connection status check
- **Redis Health**: Connection status check

### Logging

Logs are structured and include:
- Request/response details
- Error stack traces
- Performance metrics
- Security events

Log files are rotated daily:
- `logs/combined-YYYY-MM-DD.log`
- `logs/error-YYYY-MM-DD.log`

### Metrics

Key metrics to monitor:
- API response times
- Error rates
- Database connection pool usage
- Worker queue sizes
- External API success rates

## Security

### Authentication

- JWT tokens with expiration
- Secure password hashing with bcrypt
- Rate limiting on authentication endpoints

### Data Protection

- Sensitive data encrypted at rest
- API request signing for external services
- HTTPS enforcement in production

### Input Validation

- Request body validation with Joi
- SQL injection prevention with Sequelize
- XSS protection with Helmet.js

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Submit a pull request

### Code Standards

- Use ESLint for code formatting
- Write comprehensive tests
- Document new endpoints
- Follow Git commit message conventions

## Support

- **Documentation**: [docs.maestro.ae](https://docs.maestro.ae)
- **API Reference**: [api.maestro.ae/docs](https://api.maestro.ae/docs)
- **Support Email**: support@maestro.ae
- **Status Page**: [status.maestro.ae](https://status.maestro.ae)

## License

Proprietary - Tulwe Group © 2024

---

**Built with ❤️ for UAE residents**