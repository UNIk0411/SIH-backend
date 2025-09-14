const axios = require('axios');

const BASE_URL = 'http://localhost:3001';

async function testAPI() {
  console.log('Testing SIH Tourist Safety API...\n');

  try {
    console.log('1. Testing health check...');
    const healthResponse = await axios.get(`${BASE_URL}/health`);
    console.log('Health check passed');
    console.log('Blockchain connected:', healthResponse.data.blockchain.connected);
    console.log('Database connected:', healthResponse.data.services.database);
    console.log();

    console.log('2. Testing user registration...');
    const registerResponse = await axios.post(`${BASE_URL}/api/register`, {
      email: 'test@example.com',
      name: 'Test User',
      nationality: 'India',
      phoneNumber: '+919999999999',
      emergencyContact: 'emergency@contact.com'
    });

    console.log('User registration passed');
    console.log('Digital ID:', registerResponse.data.user.digitalId);
    console.log('Transaction:', registerResponse.data.blockchain.transactionHash);

    const token = registerResponse.data.token;
    const digitalId = registerResponse.data.user.digitalId;
    console.log();

    console.log('3. Testing user search by email...');
    const searchByEmailResponse = await axios.get(`${BASE_URL}/api/user/search?email=test@example.com`);
    console.log('User search by email passed');
    console.log('Found user:', searchByEmailResponse.data.user.name);
    console.log();

    console.log('4. Testing user search by Digital ID...');
    const searchByIdResponse = await axios.get(`${BASE_URL}/api/user/search?digitalId=${digitalId}`);
    console.log('User search by Digital ID passed');
    console.log('Found user:', searchByIdResponse.data.user.name);
    console.log();

    console.log('5. Testing trip start...');
    const tripResponse = await axios.post(
      `${BASE_URL}/api/trip/start`,
      {
        destination: 'Goa, India',
        accommodation: 'Beach Resort XYZ',
        tripDays: 7,
        emergencyContact: 'resort@contact.com'
      },
      {
        headers: { 'Authorization': `Bearer ${token}` }
      }
    );

    console.log('Trip start passed');
    console.log('Trip ID:', tripResponse.data.trip.tripId);
    console.log('Transaction:', tripResponse.data.trip.transactionHash);

    const tripId = tripResponse.data.trip.tripId;
    console.log();

    console.log('6. Testing SOS trigger...');
    const sosResponse = await axios.post(
      `${BASE_URL}/api/emergency/sos`,
      {
        tripId,
        location: 'Calangute Beach, Goa',
        incidentType: 'Medical Emergency',
        severity: 'High',
        additionalDetails: 'Tourist needs immediate medical assistance'
      },
      {
        headers: { 'Authorization': `Bearer ${token}` }
      }
    );

    console.log('SOS trigger passed');
    console.log('Incident ID:', sosResponse.data.emergency.incidentId);
    console.log('Transaction:', sosResponse.data.emergency.transactionHash);
    console.log();

    console.log('7. Testing police dashboard...');
    const dashboardResponse = await axios.get(`${BASE_URL}/api/police/dashboard`);
    console.log('Police dashboard passed');
    console.log('Total tourists:', dashboardResponse.data.statistics.blockchain.totalTourists);
    console.log('Active emergencies:', dashboardResponse.data.statistics.blockchain.activeIncidents);
    console.log();

    console.log('All tests passed successfully!');
    console.log('Your blockchain integration is working on Polygon Amoy');

  } catch (error) {
    console.error('Test failed:', error.message);
    if (error.response) {
      console.error('Response:', error.response.data);
    }
  }
}

testAPI();
