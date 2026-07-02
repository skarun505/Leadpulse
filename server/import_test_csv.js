import fs from 'fs';
import { parse } from 'csv-parse/sync';
import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const MAPPING = {
  bank_name: "Opportunity Name",
  lead_name: "Lead Name",
  email: "Email Address",
  phone: "Phone Number",
  owner_name: "Owner (User Name)",
  owner_email: "Owner (User Email)",
  status: "Status",
  stage: "Stage",
  sub_stage: "Sub stage",
  source_medium: "Source - Medium",
  source_campaign: "Source - Campaign",
  state: "App Form Fields - State",
  city: "App Form Fields - City",
  gender: "Gender",
  payment_status: "Form status - Payment status",
  application_form_status: "Form status - Application form status",
  created_on: "Created On",
  modified_on: "Modified On",
  batch_no: "Batch No",
  prospect_id: "Prospect Id",
  opportunity_id: "Opportunity Id"
};

async function run() {
  console.log('Reading Test Lead.csv...');
  const csvText = fs.readFileSync('../Test Lead.csv', 'utf-8');
  const records = parse(csvText, { columns: true, skip_empty_lines: true, bom: true });

  console.log(`Parsed ${records.length} records. Mapping and inserting...`);

  const rowsToInsert = records.map((row) => {
    const mapped = { raw_json: row };
    for (const [dbField, csvCol] of Object.entries(MAPPING)) {
      if (row[csvCol] !== undefined && row[csvCol] !== '') {
        mapped[dbField] = row[csvCol];
      }
    }
    
    if (!mapped.bank_name) mapped.bank_name = 'Unknown Program';
    if (!mapped.stage) mapped.stage = 'Unknown';

    // Parse DD-MM-YYYY or MM/DD/YYYY or similar depending on data
    if (mapped.created_on) {
       try { mapped.created_on = new Date(mapped.created_on).toISOString(); } catch(e) {}
    }
    if (mapped.modified_on) {
       try { mapped.modified_on = new Date(mapped.modified_on).toISOString(); } catch(e) {}
    }

    return mapped;
  });

  // Deduplicate by prospect_id (keep the last occurrence)
  const uniqueRowsMap = new Map();
  for (const row of rowsToInsert) {
    if (row.prospect_id) {
      uniqueRowsMap.set(row.prospect_id, row);
    }
  }
  const uniqueRows = Array.from(uniqueRowsMap.values());
  console.log(`Deduplicated from ${rowsToInsert.length} to ${uniqueRows.length} unique prospects.`);

  let inserted = 0;
  for (let i = 0; i < uniqueRows.length; i += 1000) {
    const batch = uniqueRows.slice(i, i + 1000);
    
    let retries = 3;
    let success = false;
    while (retries > 0 && !success) {
      try {
        const { error } = await supabase.from('leads').insert(batch);
        if (error) {
          console.error('Insert error details:', error);
          if (error.message && error.message.includes('duplicate key')) {
             console.log('Skipping batch due to duplicate key');
             success = true;
             break;
          }
          throw new Error(error.message);
        }
        success = true;
      } catch (err) {
        console.error(`Fetch failed at ${inserted}, retrying in 2s...`, err.message);
        retries--;
        await new Promise(r => setTimeout(r, 2000));
        if (retries === 0) return console.error('Aborting after 3 retries.');
      }
    }

    inserted += batch.length;
    console.log(`Inserted ${inserted} / ${uniqueRows.length}`);
  }

  console.log('Done!');
}

run();
