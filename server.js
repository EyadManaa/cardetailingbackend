const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const cors = require('cors');
const bodyParser = require('body-parser');
const multer = require('multer');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret_key_here';

// Supabase Configuration
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Configure Multer for File Uploads (Temporary storage before Supabase)
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// Middleware to verify Supabase Auth Token
const verifyToken = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader) return res.status(403).json({ error: 'No token provided' });

    const token = authHeader.split(' ')[1];

    try {
        const { data: { user }, error } = await supabase.auth.getUser(token);

        if (error || !user) {
            return res.status(401).json({ error: 'Unauthorized or invalid token' });
        }

        // Optional: Check if the user has an admin flag in metadata or a specific email
        // For now, any authenticated user via this client is considered valid for the backend
        req.user = user;
        next();
    } catch (err) {
        return res.status(401).json({ error: 'Unauthorized', details: err.message });
    }
};

// API Endpoints

// Login Endpoint (using Supabase Auth)
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body; // 'username' here typically contains the email from frontend
    try {
        const { data, error } = await supabase.auth.signInWithPassword({
            email: username,
            password: password,
        });

        if (error) throw error;

        // Return the access token and user info
        res.json({
            token: data.session.access_token,
            username: data.user.email
        });
    } catch (err) {
        res.status(401).json({ error: 'Invalid credentials', details: err.message });
    }
});

// Get all services
app.get('/api/services', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('services')
            .select('*')
            .order('id', { ascending: true });

        if (error) throw error;
        res.json(data);
    } catch (err) {
        res.status(500).send({ error: err.message });
    }
});

// Helper function to upload image to Supabase Storage
async function uploadToSupabase(file) {
    const fileName = `${Date.now()}-${file.originalname}`;
    console.log(`Attempting to upload: ${fileName} to bucket: service-images`);

    const { data, error } = await supabase.storage
        .from('service-images')
        .upload(fileName, file.buffer, {
            contentType: file.mimetype,
            upsert: false
        });

    if (error) {
        console.error('Supabase Storage Error:', error);
        if (error.message.includes('bucket not found')) {
            throw new Error("The storage bucket 'service-images' does not exist. Please create it in your Supabase Dashboard as a PUBLIC bucket.");
        }
        throw error;
    }

    const { data: publicUrlData } = supabase.storage
        .from('service-images')
        .getPublicUrl(fileName);

    return publicUrlData.publicUrl;
}

// Add a service (Protected)
app.post('/api/services', verifyToken, upload.single('image'), async (req, res) => {
    const { title, description, price } = req.body;
    console.log('Adding service:', { title, price });
    try {
        let imageUrl = '';
        if (req.file) {
            imageUrl = await uploadToSupabase(req.file);
            console.log('Image uploaded successfully:', imageUrl);
        }

        const { data, error } = await supabase
            .from('services')
            .insert([{ title, description, price: parseFloat(price), image: imageUrl }])
            .select();

        if (error) {
            console.error('Supabase Insert Error:', error);
            throw error;
        }

        console.log('Service added to database:', data[0]);
        res.json(data[0]);
    } catch (err) {
        console.error('Final Error in POST /api/services:', err.message);
        res.status(500).send({ error: err.message });
    }
});

// Update a service (Protected)
app.put('/api/services/:id', verifyToken, upload.single('image'), async (req, res) => {
    const { id } = req.params;
    const { title, description, price } = req.body;

    try {
        let updateData = { title, description, price: parseFloat(price) };
        if (req.file) {
            updateData.image = await uploadToSupabase(req.file);
        }

        const { data, error } = await supabase
            .from('services')
            .update(updateData)
            .eq('id', id)
            .select();

        if (error) throw error;
        res.json({ message: 'Service updated successfully', data: data[0] });
    } catch (err) {
        res.status(500).send({ error: err.message });
    }
});

// Delete a service (Protected)
app.delete('/api/services/:id', verifyToken, async (req, res) => {
    const { id } = req.params;
    try {
        const { error } = await supabase
            .from('services')
            .delete()
            .eq('id', id);

        if (error) throw error;
        res.json({ message: 'Service deleted' });
    } catch (err) {
        res.status(500).send({ error: err.message });
    }
});

// Get all bookings (Protected)
app.get('/api/bookings', verifyToken, async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('bookings')
            .select('*')
            .order('booking_date', { ascending: false })
            .order('booking_time', { ascending: false });

        if (error) throw error;
        res.json(data);
    } catch (err) {
        res.status(500).send({ error: err.message });
    }
});

// Create a booking (Public)
app.post('/api/bookings', async (req, res) => {
    const { customer_name, email, service_title, booking_date, booking_time, location_type, message } = req.body;
    try {
        const { data, error } = await supabase
            .from('bookings')
            .insert([{
                customer_name,
                email,
                service_title,
                booking_date,
                booking_time,
                location_type,
                message,
                status: 'Pending'
            }])
            .select();

        if (error) throw error;
        res.json({ message: 'Booking successful', id: data[0].id });
    } catch (err) {
        res.status(500).send({ error: err.message });
    }
});

// Update booking status (Protected)
app.put('/api/bookings/:id', verifyToken, async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    try {
        const { error } = await supabase
            .from('bookings')
            .update({ status })
            .eq('id', id);

        if (error) throw error;
        res.json({ message: 'Booking status updated' });
    } catch (err) {
        res.status(500).send({ error: err.message });
    }
});

// Delete a booking (Protected)
app.delete('/api/bookings/:id', verifyToken, async (req, res) => {
    const { id } = req.params;
    try {
        const { error } = await supabase
            .from('bookings')
            .delete()
            .eq('id', id);

        if (error) throw error;
        res.json({ message: 'Booking deleted' });
    } catch (err) {
        res.status(500).send({ error: err.message });
    }
});

// Get single booking status (Public)
app.get('/api/bookings/:id', async (req, res) => {
    const { id } = req.params;
    try {
        const { data, error } = await supabase
            .from('bookings')
            .select('status, service_title')
            .eq('id', id)
            .single();

        if (error) throw error;
        res.json(data);
    } catch (err) {
        res.status(500).send({ error: err.message });
    }
});

// --- Review Routes ---

// Get all reviews (Public)
app.get('/api/reviews', async (req, res) => {
    try {
        // In Supabase, joins are handled by select syntax if relations are defined
        const { data, error } = await supabase
            .from('reviews')
            .select(`
                *,
                services (
                    title
                )
            `)
            .order('created_at', { ascending: false });

        if (error) throw error;

        // Flatten the response to match previous API structure if needed
        const flattenedData = data.map(review => ({
            ...review,
            service_title: review.services ? review.services.title : null
        }));

        res.json(flattenedData);
    } catch (err) {
        res.status(500).send({ error: err.message });
    }
});

// Add a review (Public)
app.post('/api/reviews', async (req, res) => {
    const { service_id, rating, comment } = req.body;
    try {
        const { data, error } = await supabase
            .from('reviews')
            .insert([{ service_id, rating, comment }])
            .select();

        if (error) throw error;
        res.json({ message: 'Review added successfully', id: data[0].id });
    } catch (err) {
        res.status(500).send({ error: err.message });
    }
});

// Delete a review (Protected)
app.delete('/api/reviews/:id', verifyToken, async (req, res) => {
    const { id } = req.params;
    try {
        const { error } = await supabase
            .from('reviews')
            .delete()
            .eq('id', id);

        if (error) throw error;
        res.json({ message: 'Review deleted successfully' });
    } catch (err) {
        res.status(500).send({ error: err.message });
    }
});

app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});
