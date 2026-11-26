-- Tablas de Sesiones (sesiones.site). La app también las crea sola al arrancar.
-- Importar opcionalmente en phpMyAdmin sobre la base u731277802_bd.

CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(16) PRIMARY KEY,
    handle VARCHAR(40) NOT NULL UNIQUE,
    email VARCHAR(200) NOT NULL UNIQUE,
    data LONGTEXT NOT NULL,
    created_at DATETIME NOT NULL
  ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bookings (
    id VARCHAR(48) PRIMARY KEY,
    user_id VARCHAR(16) NOT NULL,
    date CHAR(10) NOT NULL,
    time CHAR(5) NOT NULL,
    status VARCHAR(16) NOT NULL,
    data LONGTEXT NOT NULL,
    created_at DATETIME NOT NULL,
    INDEX idx_bookings_user_date (user_id, date)
  ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS galleries (
    id VARCHAR(16) PRIMARY KEY,
    user_id VARCHAR(16) NOT NULL,
    slug VARCHAR(16) NOT NULL UNIQUE,
    data LONGTEXT NOT NULL,
    created_at DATETIME NOT NULL,
    INDEX idx_galleries_user (user_id)
  ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
