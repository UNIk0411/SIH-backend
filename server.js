require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const jwt = require('jsonwebtoken');
const BlockchainService = require('./services/blockchainService');
console.log('CONTRACT_ADDRESS:', process.env.CONTRACT_ADDRESS);
console.log('MASTER_PRIVATE_KEY:', process.env.MASTER_PRIVATE_KEY ? 'SET' : 'NOT SET');
console.log('SUPABASE_URL:', process.env.SUPABASE_URL);
console.log('Loaded env:', {
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_KEY: process.env.SUPABASE_KEY ? '***loaded***' : 'MISSING',
  NODE_ENV: process.env.NODE_ENV
});

const app = express();
app.use(express.json());
app.use(cors());

console.log('Starting SIH Tourist Safety Backend...');
console.log('Environment:', process.env.NODE_ENV);
console.log('Network: Polygon Amoy');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);
const blockchainService = new BlockchainService();

app.get('/health', async (req, res) => {
  try {
    const { data, error } = await supabase.from('users').select('count').limit(1);
    const blockchainStatus = await blockchainService.testConnection();
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      services: {
        database: error ? 'error' : 'connected',
        blockchain: blockchainStatus.connected ? 'connected' : 'error',
        server: 'running'
      },
      blockchain: blockchainStatus,
      environment: process.env.NODE_ENV
    });
  } catch (error) {
    res.status(500).json({
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

app.post('/api/register', async (req, res) => {
  try {
    const { email, name, nationality, phoneNumber, emergencyContact } = req.body;
    if (!email || !name) {
      return res.status(400).json({ 
        error: 'Email and name are required',
        code: 'MISSING_REQUIRED_FIELDS'
      });
    }

    const { data: existingUser } = await supabase
      .from('users')
      .select('id, email')
      .eq('email', email)
      .single();

    if (existingUser) {
      return res.status(409).json({ 
        error: 'User already exists with this email',
        code: 'USER_EXISTS'
      });
    }

    const walletInfo = await blockchainService.createTouristWallet();
    const blockchainResult = await blockchainService.createDigitalID(
      walletInfo.address,
      name,
      nationality || 'Unknown',
      phoneNumber || 'Unknown'
    );

    const { data: newUser, error: dbError } = await supabase
      .from('users')
      .insert([{
        email,
        name,
        nationality,
        phone_number: phoneNumber,
        emergency_contact: emergencyContact,
        blockchain_wallet_address: walletInfo.address,
        blockchain_private_key: walletInfo.privateKey,
        blockchain_digital_id: parseInt(blockchainResult.digitalId),
        blockchain_transaction_hash: blockchainResult.transactionHash,
        is_profile_complete: !!(nationality && phoneNumber)
      }])
      .select()
      .single();

    if (dbError) throw new Error(`Database error: ${dbError.message}`);

    const token = jwt.sign(
      { userId: newUser.id, email: newUser.email, digitalId: newUser.blockchain_digital_id, role: newUser.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      success: true,
      message: 'User registered successfully with Blockchain Digital ID',
      token,
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        digitalId: newUser.blockchain_digital_id,
        walletAddress: newUser.blockchain_wallet_address,
        role: newUser.role,
        isProfileComplete: newUser.is_profile_complete
      },
      blockchain: {
        digitalId: blockchainResult.digitalId,
        transactionHash: blockchainResult.transactionHash,
        blockNumber: blockchainResult.blockNumber,
        explorerUrl: `https://www.oklink.com/amoy/tx/${blockchainResult.transactionHash}`
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Registration failed',
      message: error.message,
      code: 'REGISTRATION_FAILED'
    });
  }
});

app.get('/api/user/search', async (req, res) => {
  try {
    const { email, digitalId } = req.query;
    if (!email && !digitalId) {
      return res.status(400).json({
        error: 'Either email or digitalId parameter is required',
        code: 'MISSING_SEARCH_PARAMETER'
      });
    }

    let query = supabase.from('users').select(`
      id, name, email, nationality, phone_number,
      blockchain_digital_id, blockchain_wallet_address,
      is_profile_complete, role, created_at
    `);

    if (email) {
      query = query.ilike('email', email.trim());
    } else {
      query = query.eq('blockchain_digital_id', parseInt(digitalId));
    }

    const { data: user, error } = await query.single();

    if (error || !user) {
      return res.status(404).json({
        error: 'User not found',
        searchedBy: email ? 'email' : 'digitalId',
        searchValue: email || digitalId,
        code: 'USER_NOT_FOUND'
      });
    }

    res.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        nationality: user.nationality,
        phoneNumber: user.phone_number,
        digitalId: user.blockchain_digital_id,
        walletAddress: user.blockchain_wallet_address,
        role: user.role,
        isProfileComplete: user.is_profile_complete,
        registeredAt: user.created_at
      }
    });
  } catch (err) {
    res.status(500).json({
      error: 'Search failed',
      message: err.message,
      code: 'SEARCH_FAILED'
    });
  }
});


app.post('/api/trip/start', authenticateToken, async (req, res) => {
  try {
    const { destination, accommodation, tripDays, emergencyContact } = req.body;
    const userId = req.user.userId;
    const digitalId = req.user.digitalId;

    if (!destination || !tripDays) {
      return res.status(400).json({
        error: 'Destination and trip duration are required',
        code: 'MISSING_TRIP_DETAILS'
      });
    }

    const tripResult = await blockchainService.startTrip(
      digitalId,
      destination,
      accommodation || 'Not specified',
      parseInt(tripDays)
    );

    const { data: trip, error } = await supabase
      .from('trips')
      .insert([{
        user_id: userId,
        blockchain_digital_id: digitalId,
        blockchain_trip_id: parseInt(tripResult.tripId),
        blockchain_transaction_hash: tripResult.transactionHash,
        destination,
        accommodation,
        trip_duration_days: parseInt(tripDays),
        emergency_contact_info: emergencyContact,
        current_location: destination
      }])
      .select()
      .single();

    if (error) throw new Error(`Failed to save trip: ${error.message}`);

    res.status(201).json({
      success: true,
      message: 'Trip started successfully',
      trip: {
        id: trip.id,
        tripId: tripResult.tripId,
        destination: trip.destination,
        accommodation: trip.accommodation,
        duration: trip.trip_duration_days,
        status: trip.status,
        startDate: trip.start_date,
        transactionHash: tripResult.transactionHash,
        explorerUrl: `https://www.oklink.com/amoy/tx/${tripResult.transactionHash}`
      }
    });

  } catch (error) {
    res.status(500).json({ 
      error: 'Trip creation failed',
      message: error.message,
      code: 'TRIP_CREATION_FAILED'
    });
  }
});

app.post('/api/emergency/sos', authenticateToken, async (req, res) => {
  try {
    const { tripId, location, incidentType, severity, additionalDetails } = req.body;
    const userId = req.user.userId;

    if (!tripId || !location || !incidentType || !severity) {
      return res.status(400).json({
        error: 'Trip ID, location, incident type, and severity are required',
        code: 'MISSING_EMERGENCY_DETAILS'
      });
    }

    const sosResult = await blockchainService.triggerSOS(
      parseInt(tripId),
      location,
      incidentType,
      severity
    );

    const { data: emergency, error } = await supabase
      .from('emergencies')
      .insert([{
        user_id: userId,
        blockchain_trip_id: parseInt(tripId),
        blockchain_incident_id: parseInt(sosResult.incidentId),
        blockchain_transaction_hash: sosResult.transactionHash,
        location,
        incident_type: incidentType,
        severity,
        additional_details: additionalDetails
      }])
      .select()
      .single();

    if (error) throw new Error(`Failed to save emergency: ${error.message}`);

    res.status(201).json({
      success: true,
      message: 'SOS alert triggered successfully',
      emergency: {
        id: emergency.id,
        incidentId: sosResult.incidentId,
        tripId,
        location,
        incidentType,
        severity,
        status: emergency.status,
        reportedAt: emergency.reported_at,
        transactionHash: sosResult.transactionHash,
        explorerUrl: `https://www.oklink.com/amoy/tx/${sosResult.transactionHash}`
      }
    });

  } catch (error) {
    res.status(500).json({ 
      error: 'SOS trigger failed',
      message: error.message,
      code: 'SOS_TRIGGER_FAILED'
    });
  }
});

app.get('/api/police/dashboard', async (req, res) => {
  try {
    const blockchainStats = await blockchainService.getSystemStats();

    const { data: activeEmergencies, error: emergencyError } = await supabase
      .from('emergencies')
      .select(`
        *,
        users!inner (name, nationality, phone_number, blockchain_digital_id),
        trips!emergencies_blockchain_trip_id_fkey (destination, accommodation, current_location)
      `)
      .eq('status', 'active')
      .order('reported_at', { ascending: false })
      .limit(50);

    const { data: recentTrips, error: tripError } = await supabase
      .from('trips')
      .select(`*, users!inner (name, nationality)`)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(20);

    res.json({
      success: true,
      statistics: {
        blockchain: blockchainStats,
        database: {
          activeEmergencies: activeEmergencies?.length || 0,
          activeTrips: recentTrips?.length || 0
        }
      },
      activeEmergencies: activeEmergencies || [],
      recentTrips: recentTrips || [],
      lastUpdated: new Date().toISOString()
    });

  } catch (error) {
    res.status(500).json({ 
      error: 'Dashboard data retrieval failed',
      message: error.message,
      code: 'DASHBOARD_ERROR'
    });
  }
});

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: 'Access token required', code: 'MISSING_TOKEN' });

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token', code: 'INVALID_TOKEN' });
    req.user = user;
    next();
  });
}

app.use((err, req, res, next) => {
  res.status(500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
  });
});

app.use(/.*/, (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, async () => {
  console.log(`SIH Backend running on http://localhost:${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);

  console.log('Available API endpoints:');
  console.log('POST /api/register');
  console.log('GET  /api/user/search');
  console.log('POST /api/trip/start');
  console.log('POST /api/emergency/sos');
  console.log('GET  /api/police/dashboard');

  try {
    const blockchainStatus = await blockchainService.testConnection();
    if (blockchainStatus.connected) console.log('Blockchain connection successful');
    else console.log('Blockchain connection failed');
  } catch (error) {
    console.log('Blockchain connection error:', error.message);
  }
});

module.exports = app;
