CREATE TABLE `codem_mphone_data` (
    `id` INT(11) NOT NULL AUTO_INCREMENT,
    `owner` VARCHAR(100) NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
    `phone_number` VARCHAR(20) NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
    `settings` LONGTEXT NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
    `last_update` TIMESTAMP NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
    `setup_finish` TINYINT(4) NULL DEFAULT '0',
    `email` CHAR(50) NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
    `emailpassword` CHAR(50) NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
    `securityanswer` CHAR(50) NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
    `ringtones` LONGTEXT NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
    `myapps` LONGTEXT NULL DEFAULT NULL COLLATE 'utf8mb4_unicode_ci',
    PRIMARY KEY (`id`) USING BTREE,
    UNIQUE INDEX `uk_phone_number` (`phone_number`) USING BTREE,
    INDEX `idx_last_update` (`last_update`) USING BTREE,
    INDEX `idx_settings` (`settings`(768)) USING BTREE
)
COLLATE='utf8mb4_unicode_ci'
ENGINE=InnoDB;
