# SIH Digital ID & Wallet Backend

This project is a **Node.js + Express** backend that allows users to register, get a Digital ID, and create a blockchain wallet.  
Smart contracts are deployed via **Remix IDE** on a blockchain (Polygon / Ethereum testnet).

---

## Features

- User Registration with:
  - Digital ID creation
  - Blockchain wallet generation
- Search user by email or Digital ID
- Integration with smart contract deployed via Remix
- REST API with JSON responses

---

##  Tech Stack

- **Backend**: Node.js, Express, Axios  
- **Database**: PostgreSQL / Supabase  
- **Blockchain**: Solidity, Remix IDE  
- **Environment**: `.env` file for secrets


---

## Installation & Setup

### 1️. Clone Repository

```bash
git clone https://github.com/<your-username>/SIH-backend.git
cd SIH-backend/backend
```
### 2️. Install Dependencies
```bash
npm install
```
### 3️. Create .env file

Add the following values:
```bash
PORT=3001
DATABASE_URL=postgresql://<user>:<password>@<host>:<port>/<database>
PRIVATE_KEY=<your-wallet-private-key>
RPC_URL=https://rpc-amoy.polygon.technology/
CONTRACT_ADDRESS=<smart-contract-address>
```
### 4️. Run Server
```bash
npm run dev
```
### 🗄️ Database Setup

Create the users table:

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  nationality TEXT,
  phone_number TEXT,
  wallet_address TEXT,
  digital_id SERIAL,
  is_profile_complete BOOLEAN DEFAULT FALSE
);


Verify DB connection:

node scripts/testDB.js

### API Testing
1. Register User
curl.exe -X POST http://localhost:3001/api/register ^
  -H "Content-Type: application/json" ^
  -d "{\"email\":\"test@example.com\",\"name\":\"Test User\",\"nationality\":\"India\",\"phoneNumber\":\"+919876543210\"}"


## Expected Response

{
  "success": true,
  "user": {
    "digitalId": 1,
    "walletAddress": "0x742d35Cc..."
  },
  "blockchain": {
    "transactionHash": "0x9f8e7d6c..."
  }
}

2. Search User by Email
curl.exe -X GET "http://localhost:3001/api/user/email/test@example.com"

### 🔗 Deploy Smart Contract with Remix IDE

Open Remix IDE
.

Create DigitalID.sol:
```bash
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract DigitalID {
    struct User {
        string email;
        string name;
        string nationality;
        string phoneNumber;
    }

    mapping(address => User) public users;

    event UserRegistered(address indexed wallet, string email);

    function registerUser(
        string memory email,
        string memory name,
        string memory nationality,
        string memory phoneNumber
    ) public {
        users[msg.sender] = User(email, name, nationality, phoneNumber);
        emit UserRegistered(msg.sender, email);
    }
}

```
Compile → Deploy on Polygon Amoy Testnet.

Copy the deployed Contract Address → put it into .env.
