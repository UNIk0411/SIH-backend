const { ethers } = require('ethers');
const path = require('path');
const contractJson = require(path.join(__dirname, '..', 'DigitalID.json'));


class BlockchainService {
  constructor() {
  console.log('=== ENVIRONMENT DEBUG ===');
  console.log('CONTRACT_ADDRESS:', process.env.CONTRACT_ADDRESS);
  console.log('MASTER_PRIVATE_KEY exists:', !!process.env.MASTER_PRIVATE_KEY);
  console.log('POLYGON_AMOY_RPC:', process.env.POLYGON_AMOY_RPC);
  console.log('========================');
  

    this.provider = new ethers.providers.JsonRpcProvider(
      process.env.POLYGON_AMOY_RPC || 'https://rpc-amoy.polygon.technology/'
    );

    this.masterWallet = new ethers.Wallet(
      process.env.MASTER_PRIVATE_KEY,
      this.provider
    );

    this.contract = new ethers.Contract(
        process.env.CONTRACT_ADDRESS,
        contractJson.abi,
        this.masterWallet
    );
  }

  async testConnection() {
    try {
      const network = await this.provider.getNetwork();
      const balance = await this.masterWallet.getBalance();

      return {
        connected: true,
        network: network.name,
        chainId: network.chainId,
        walletBalance: ethers.utils.formatEther(balance),
        contractAddress: process.env.CONTRACT_ADDRESS
      };
    } catch (error) {
      return { connected: false, error: error.message };
    }
  }

  async createTouristWallet() {
    const wallet = ethers.Wallet.createRandom();
    return { address: wallet.address, privateKey: wallet.privateKey };
  }

  async createDigitalID(touristAddress, name, nationality, phone) {
  const feeData = await this.provider.getFeeData();

  const tx = await this.contract.createDigitalID(
    touristAddress,
    name,
    nationality,
    phone,
    {
       maxFeePerGas: ethers.utils.parseUnits("50", "gwei"),          // total max fee
      maxPriorityFeePerGas: ethers.utils.parseUnits("25", "gwei")   // tip
    }
  );

  const receipt = await tx.wait();
  const event = receipt.events.find(e => e.event === "DigitalIDCreated");

  return {
    digitalId: event.args.digitalId.toString(),
    transactionHash: receipt.transactionHash
  };
}


  
  async startTrip(digitalId, destination, accommodation, tripDays) {
  try {
    const tx = await this.contract.startTrip(
      digitalId, 
      destination, 
      accommodation, 
      tripDays,
      {
        maxFeePerGas: ethers.utils.parseUnits("50", "gwei"),
        maxPriorityFeePerGas: ethers.utils.parseUnits("25", "gwei")
      }
    );
    
    const receipt = await tx.wait();
    const event = receipt.events.find(e => e.event === 'TripStarted');
    
    return {
      tripId: event.args.tripId.toString(),
      transactionHash: receipt.transactionHash
    };
  } catch (error) {
    console.error('Trip creation error:', error);
    throw error;
  }
}

  async triggerSOS(tripId, location, incidentType, severity) {
  try {
    const tx = await this.contract.triggerSOS(
      tripId, 
      location, 
      incidentType, 
      severity,
      {
        maxFeePerGas: ethers.utils.parseUnits("50", "gwei"),
        maxPriorityFeePerGas: ethers.utils.parseUnits("25", "gwei")
      }
    );
    
    const receipt = await tx.wait();
    const event = receipt.events.find(e => e.event === 'SOSTriggered');
    
    return {
      incidentId: event.args.incidentId.toString(),
      transactionHash: receipt.transactionHash
    };
  } catch (error) {
    console.error('SOS trigger error:', error);
    throw error;
  }
}

  async getSystemStats() {
    const stats = await this.contract.getSystemStats();
    return {
      totalTourists: stats.totalTourists.toString(),
      totalTrips: stats.totalTrips.toString(),
      totalIncidents: stats.totalIncidents.toString(),
      activeIncidents: stats.activeIncidents.toString()
    };
  }
}

module.exports = BlockchainService;