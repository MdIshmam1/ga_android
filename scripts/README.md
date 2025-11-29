# Username Fix Script

## Fixing Existing Usernames with Spaces

If you have existing test accounts with spaces in their usernames, follow these steps:

### Option 1: Using Supabase SQL Editor (Recommended)

1. Go to your Supabase Dashboard
2. Navigate to **SQL Editor**
3. Open the file `fix-usernames.sql` from this directory
4. Copy and paste the SQL script into the SQL Editor
5. Click **Run** to execute

The script will:
- Find all usernames containing spaces
- Replace spaces with underscores
- Handle duplicates by appending numbers (e.g., `john_doe_1`, `john_doe_2`)
- Show a notice for each updated user

### Option 2: Manual Update via Supabase Dashboard

1. Go to your Supabase Dashboard
2. Navigate to **Table Editor** → **users** table
3. Find users with spaces in their usernames
4. Manually update each username:
   - Replace spaces with underscores
   - Ensure no duplicates exist

### Adding Unique Constraint (Optional but Recommended)

To prevent duplicate usernames at the database level, run this SQL in Supabase:

```sql
-- Add unique constraint on username
ALTER TABLE users 
ADD CONSTRAINT users_username_unique UNIQUE (username);

-- If you get an error about existing duplicates, first fix them:
-- 1. Find duplicates:
SELECT username, COUNT(*) 
FROM users 
WHERE username IS NOT NULL 
GROUP BY username 
HAVING COUNT(*) > 1;

-- 2. Update duplicates manually or use the fix script above
-- 3. Then add the constraint
```

## What Changed

- **Username is now mandatory** during sign up
- **No spaces allowed** in usernames (automatically removed as user types)
- **Username uniqueness** is checked before account creation
- **Validation rules**:
  - Minimum 3 characters
  - Maximum 20 characters
  - Only letters, numbers, and underscores allowed
  - No spaces

