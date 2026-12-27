-- Most password managers mark their copies as private. Excluding them covers the ones that do not.
INSERT OR IGNORE INTO excluded_applications (application_identifier, display_name) VALUES
    ('1Password.exe', '1Password'),
    ('Bitwarden.exe', 'Bitwarden'),
    ('Dashlane.exe', 'Dashlane'),
    ('Enpass.exe', 'Enpass'),
    ('KeePass.exe', 'KeePass'),
    ('KeePassXC.exe', 'KeePassXC'),
    ('LastPass.exe', 'LastPass'),
    ('NordPass.exe', 'NordPass'),
    ('ProtonPass.exe', 'Proton Pass'),
    ('RoboForm.exe', 'RoboForm');
