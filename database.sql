CREATE DATABASE IF NOT EXISTS cardetailing_db;
USE cardetailing_db;

CREATE TABLE IF NOT EXISTS services (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    price DECIMAL(10, 2) NOT NULL,
    image TEXT
);

CREATE TABLE IF NOT EXISTS bookings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    customer_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    service_title VARCHAR(255),
    booking_date DATE,
    booking_time TIME,
    location_type ENUM('shop', 'mobile') DEFAULT 'shop',
    message TEXT
);
