-- Existing explicit sidebar selections bypass the legacy default menu.
-- Add only the system link. The settings page already requires administrator access.
UPDATE factory_users
SET sidebar_modules_json = json_insert(sidebar_modules_json, '$[#]', 'image-settings')
WHERE role = 'admin'
  AND json_valid(sidebar_modules_json)
  AND json_extract(sidebar_modules_json, '$[0]') IN ('@sidebar:v1', '@sidebar:v2')
  AND EXISTS (SELECT 1 FROM json_each(sidebar_modules_json) WHERE value = 'factory-api')
  AND NOT EXISTS (SELECT 1 FROM json_each(sidebar_modules_json) WHERE value = 'image-settings');
