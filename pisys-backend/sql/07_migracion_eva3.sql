-- =====================================================================================
-- PISYS EVA3 · Migración del esquema de EVA2 para el backend Node.js
-- Ejecutar DESPUÉS de pisys_oracle_completo.sql (y PISYS_EVA2_DB.sql). Es re-ejecutable: cada cambio comprueba si ya existe.
-- NOTA: no se ha podido ejecutar contra una base Oracle real en el entorno donde se escribió; pruébelo primero en su XEPDB1.
-- =====================================================================================
SET SERVEROUTPUT ON

-- Utilidad: ejecuta DDL ignorando "ya existe" (ORA-01430 columna, ORA-00955 objeto, ORA-02260 PK, ORA-02261/02264 constraint)
DECLARE
  PROCEDURE ddl(p_sql VARCHAR2) IS
  BEGIN
    EXECUTE IMMEDIATE p_sql;
    DBMS_OUTPUT.PUT_LINE('OK    ' || SUBSTR(p_sql, 1, 90));
  EXCEPTION
    WHEN OTHERS THEN
      IF SQLCODE IN (-1430, -955, -2260, -2261, -2264, -2275, -1408, -2443) THEN
        DBMS_OUTPUT.PUT_LINE('YA    ' || SUBSTR(p_sql, 1, 90));
      ELSE
        DBMS_OUTPUT.PUT_LINE('ERROR ' || SQLERRM || ' -> ' || SUBSTR(p_sql, 1, 90));
        RAISE;
      END IF;
  END;
BEGIN
  -- ---- Cargo: categoría para el filtro del portal ---------------------------------
  ddl('ALTER TABLE Cargo ADD (categoria VARCHAR2(40) DEFAULT ''Administración'' NOT NULL)');

  -- ---- Empleado: credenciales (hash scrypt, nunca la contraseña) y baja lógica -----
  ddl('ALTER TABLE Empleado ADD (password_hash VARCHAR2(200))');
  ddl('ALTER TABLE Empleado ADD (activo NUMBER(1) DEFAULT 1 NOT NULL)');
  ddl('ALTER TABLE Empleado ADD CONSTRAINT ck_empleado_activo CHECK (activo IN (0, 1))');

  -- ---- Solicitud_Cargo: estado Pendiente → En proceso → Finalizada -----------------
  ddl('ALTER TABLE Solicitud_Cargo ADD (estado VARCHAR2(20) DEFAULT ''Pendiente'' NOT NULL)');
  ddl('ALTER TABLE Solicitud_Cargo ADD (fecha_solicitud DATE DEFAULT SYSDATE NOT NULL)');
  ddl('ALTER TABLE Solicitud_Cargo ADD CONSTRAINT ck_solicitud_estado CHECK (estado IN (''Pendiente'', ''En proceso'', ''Finalizada''))');

  -- ---- Detalle_Solicitud_Cargo = oferta: modalidad, cupos, funciones, beneficios, sueldo
  ddl('ALTER TABLE Detalle_Solicitud_Cargo ADD (modalidad VARCHAR2(12) DEFAULT ''presencial'' NOT NULL)');
  ddl('ALTER TABLE Detalle_Solicitud_Cargo ADD (cupos NUMBER(4) DEFAULT 1 NOT NULL)');
  ddl('ALTER TABLE Detalle_Solicitud_Cargo ADD (funciones VARCHAR2(4000))');
  ddl('ALTER TABLE Detalle_Solicitud_Cargo ADD (beneficios VARCHAR2(4000))');
  ddl('ALTER TABLE Detalle_Solicitud_Cargo ADD (sueldo_min NUMBER(12))');
  ddl('ALTER TABLE Detalle_Solicitud_Cargo ADD (sueldo_max NUMBER(12))');
  ddl('ALTER TABLE Detalle_Solicitud_Cargo ADD CONSTRAINT ck_detalle_modalidad CHECK (modalidad IN (''presencial'', ''híbrida'', ''remota''))');
  ddl('ALTER TABLE Detalle_Solicitud_Cargo ADD CONSTRAINT ck_detalle_cupos CHECK (cupos BETWEEN 1 AND 999)');
  ddl('ALTER TABLE Detalle_Solicitud_Cargo ADD CONSTRAINT ck_detalle_sueldo CHECK (sueldo_min IS NULL OR sueldo_max IS NULL OR sueldo_min <= sueldo_max)');

  -- ---- Entrevista: hora, modalidad, enlace y notas (calendario) -------------------
  ddl('ALTER TABLE Entrevista ADD (hora_inicio VARCHAR2(5) DEFAULT ''09:00'' NOT NULL)');
  ddl('ALTER TABLE Entrevista ADD (modalidad VARCHAR2(12) DEFAULT ''presencial'' NOT NULL)');
  ddl('ALTER TABLE Entrevista ADD (enlace VARCHAR2(300))');
  ddl('ALTER TABLE Entrevista ADD (notas VARCHAR2(1000))');
  ddl('ALTER TABLE Entrevista ADD CONSTRAINT ck_entrevista_modalidad CHECK (modalidad IN (''presencial'', ''virtual''))');

  -- ---- Documento: el archivo vive en disco (carpeta del candidato), no en el BLOB ---
  ddl('ALTER TABLE Documento ADD (id_postulacion NUMBER)');
  ddl('ALTER TABLE Documento ADD (ruta_archivo VARCHAR2(400))');
  ddl('ALTER TABLE Documento ADD CONSTRAINT fk_doc_postulacion FOREIGN KEY (id_postulacion) REFERENCES Postulacion (id_postulacion) ON DELETE CASCADE');
  ddl('CREATE INDEX ix_doc_postulacion ON Documento (id_postulacion)');
  -- Carpeta_Candidato: una carpeta por candidato, con nombre "<nombre>-<id único>"
  ddl('CREATE TABLE Carpeta_Candidato (
         id_carpeta      NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
         id_candidato    NUMBER NOT NULL,
         nombre_carpeta  VARCHAR2(120) NOT NULL,
         ruta            VARCHAR2(400) NOT NULL,
         fecha_creacion  TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
         CONSTRAINT fk_carpeta_candidato FOREIGN KEY (id_candidato) REFERENCES Candidato (id_candidato) ON DELETE CASCADE,
         CONSTRAINT uq_carpeta_candidato UNIQUE (id_candidato),
         CONSTRAINT uq_carpeta_nombre    UNIQUE (nombre_carpeta)
       )');
END;
/

-- Sentencias que no admiten el patrón anterior (se ejecutan una vez) ---------------------------------
-- 1) El CV ya no se guarda como BLOB: se permite NULL (si ya es NULL, Oracle responde ORA-01451 y se ignora).
BEGIN EXECUTE IMMEDIATE 'ALTER TABLE Documento MODIFY (contenido NULL)'; EXCEPTION WHEN OTHERS THEN IF SQLCODE <> -1451 THEN RAISE; END IF; END;
/
-- 2) Límite de tamaño: el backend valida MAX_CV_BYTES (2 MB por defecto) → la restricción de 1 MB de EVA2 se amplía a 5 MB.
BEGIN EXECUTE IMMEDIATE 'ALTER TABLE Documento DROP CONSTRAINT ck_doc_tamano'; EXCEPTION WHEN OTHERS THEN IF SQLCODE <> -2443 THEN RAISE; END IF; END;
/
ALTER TABLE Documento ADD CONSTRAINT ck_doc_tamano CHECK (tamano > 0 AND tamano <= 5242880);
-- 3) Varias entrevistas el mismo día: la agenda ahora es (entrevistador, fecha, hora).
BEGIN EXECUTE IMMEDIATE 'ALTER TABLE Entrevista DROP CONSTRAINT uq_entrevista_agenda'; EXCEPTION WHEN OTHERS THEN IF SQLCODE <> -2443 THEN RAISE; END IF; END;
/
ALTER TABLE Entrevista ADD CONSTRAINT uq_entrevista_agenda UNIQUE (id_empleado, fecha_entrevista, hora_inicio);

-- Roles y estados que el backend espera (ya existen si ejecutó pisys_oracle_completo.sql) -----------------
MERGE INTO Rol r USING (SELECT 'Administrador' n FROM dual UNION ALL SELECT 'Analista' FROM dual UNION ALL SELECT 'Líder evaluador' FROM dual) x
  ON (LOWER(r.nombre_rol) = LOWER(x.n)) WHEN NOT MATCHED THEN INSERT (nombre_rol) VALUES (x.n);
MERGE INTO Estado e USING (SELECT 'Postulado' n FROM dual UNION ALL SELECT 'En Revisión' FROM dual UNION ALL SELECT 'Aprobado' FROM dual UNION ALL SELECT 'Rechazado' FROM dual) x
  ON (LOWER(e.nombre_estado) = LOWER(x.n)) WHEN NOT MATCHED THEN INSERT (nombre_estado) VALUES (x.n);
COMMIT;

-- Verificación rápida (debe listar las columnas nuevas)
SELECT table_name, column_name FROM user_tab_columns
 WHERE (table_name, column_name) IN (('CARGO','CATEGORIA'),('EMPLEADO','PASSWORD_HASH'),('SOLICITUD_CARGO','ESTADO'),
       ('DETALLE_SOLICITUD_CARGO','CUPOS'),('ENTREVISTA','HORA_INICIO'),('DOCUMENTO','RUTA_ARCHIVO'))
 ORDER BY 1, 2;

-- Las contraseñas NO se cargan por SQL (se guardan con hash scrypt). Para los empleados de demostración de EVA2:
--   USUARIO_PASSWORD='...' node scripts/fijar-password.js analista@pisys.test
