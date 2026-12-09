CREATE TABLE aceite_documento (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    usuario_id INT NOT NULL,
    tipo_perfil ENUM('EMPRESA', 'MOTORISTA') NOT NULL,
    tipo_documento ENUM('TERMOS_DE_USO', 'POLITICA_DE_PRIVACIDADE') NOT NULL,
    natureza_registro ENUM('ACEITE', 'CIENCIA') NOT NULL,
    versao_documento VARCHAR(30) NOT NULL,
    aceito_em DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT uq_aceite_documento_usuario_versao
        UNIQUE (usuario_id, tipo_documento, versao_documento),
    CONSTRAINT fk_aceite_documento_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuario(id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
    CONSTRAINT chk_aceite_documento_natureza
        CHECK (
            (tipo_documento = 'TERMOS_DE_USO' AND natureza_registro = 'ACEITE') OR
            (tipo_documento = 'POLITICA_DE_PRIVACIDADE' AND natureza_registro = 'CIENCIA')
        ),
    INDEX idx_aceite_documento_usuario (usuario_id, aceito_em)
);

DELIMITER $$

CREATE TRIGGER trg_aceite_documento_no_update
BEFORE UPDATE ON aceite_documento
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Registros de aceite são imutáveis.';
END$$

CREATE TRIGGER trg_aceite_documento_no_delete
BEFORE DELETE ON aceite_documento
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Registros de aceite não podem ser excluídos.';
END$$

DELIMITER ;
