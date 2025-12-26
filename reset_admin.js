const mysql = require('mysql');
const bcrypt = require('bcryptjs');

const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'cardetailing_db'
});

db.connect((err) => {
    if (err) {
        console.error('Connection failed:', err);
        process.exit(1);
    }
    console.log('Connected to DB');

    const username = 'admin';
    const password = 'admin';

    bcrypt.hash(password, 10, (err, hash) => {
        if (err) {
            console.error('Hashing failed:', err);
            process.exit(1);
        }

        // Delete existing admin to ensure clean slate
        db.query('DELETE FROM admins WHERE username = ?', [username], (err) => {
            if (err) {
                console.error('Delete failed:', err);
                process.exit(1);
            }
            console.log('Deleted existing admin (if any)');

            // Insert new admin
            const sql = 'INSERT INTO admins (username, password) VALUES (?, ?)';
            db.query(sql, [username, hash], (err) => {
                if (err) {
                    console.error('Insert failed:', err);
                    process.exit(1);
                }
                console.log('SUCCESS: Admin user reset to: admin / admin');
                db.end();
            });
        });
    });
});
