// Run against the owned browser-smoke server only. No external navigation.
import assert from 'node:assert/strict';
export async function familyRegression({browser, origin, identity, owner, admin, fixture}) {
  assert.equal(origin, 'http://127.0.0.1:4470');
  const context = await browser.newContext({serviceWorkers:'block'});
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  const portal = origin + '/family-access';
  const card = name => page.locator('article').filter({has:page.getByRole('heading',{level:2,name,exact:true})});
  const notice = async value => { await page.waitForURL(url=>url.searchParams.get('notice')===value); };
  let intakePayload = null;
  await page.route('**/api/family-info-intake', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    intakePayload = route.request().postDataJSON();
    return route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({message:'Information saved for coach review.'})});
  });
  const login = async (password, email = fixture.email) => {
    await page.goto(portal);
    await page.getByText('Family account sign-in',{exact:true}).click();
    await page.locator('form').filter({has:page.getByRole('button',{name:'Sign in',exact:true})}).locator('input[name=email]').fill(email);
    await page.locator('input[name=password]').fill(password);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
  };
  const consume = async token => {
    await page.goto(portal+'?token='+token);
    await page.getByRole('button',{name:'Continue to sign in'}).click();
  };
  try {
    await page.goto(portal);
    await page.getByLabel('Athlete’s first name').fill('Portal');
    await page.getByLabel('Athlete’s last name').fill('Fixture');
    await page.getByLabel('Parent email').fill('fixture@example.invalid');
    await page.getByLabel('Athlete’s date of birth').fill('2012-01-02');
    await page.getByLabel('Age group').selectOption('14U');
    for (const [rank, number] of [4, 9, 12].entries()) await page.getByLabel('Choice '+(rank+1)).fill(String(number));
    await page.getByLabel('Jersey size').selectOption('AM');
    await page.getByRole('button',{name:'Submit jersey choices'}).click();
    await page.getByText('Information saved for coach review.',{exact:true}).waitFor();
    assert.deepEqual(intakePayload, {first_name:'Portal',last_name:'Fixture',contact_email:'fixture@example.invalid',date_of_birth:'2012-01-02',age_group:'14U',choice1:'4',choice2:'9',choice3:'12',jersey_size:'AM',website:''});
    await login('01022014'); await notice('setup_check_email');
    await login(fixture.birthdate, 'unknown@example.invalid'); await notice('setup_check_email');
    assert.equal(fixture.sent.length, 0);
    fixture.rejectNextEmail();
    await login(fixture.birthdate); await notice('setup_unavailable');
    assert.equal(fixture.sent.length,1); assert.equal(fixture.requests.size,0);
    await login(fixture.birthdate); await notice('setup_check_email');
    assert.equal(fixture.sent.length,2); assert.equal(fixture.requests.size,1);
    await login(fixture.birthdate); await notice('setup_rate_limited');
    assert.equal(fixture.sent.length,2,'successful request is throttled');
    await consume(fixture.expiredToken); await notice('expired');
    const token = fixture.sent.at(-1).token;
    await consume(token); await notice('setup');
    for(const name of fixture.siblings) await page.getByRole('heading',{name,exact:true}).waitFor();
    assert.equal(await page.getByRole('heading',{name:fixture.outsider,exact:true}).count(),0);
    const password = 'Synthetic-password-2027!';
    await page.getByLabel('New password (12 characters minimum)').fill(password);
    await page.getByLabel('Confirm password').fill(password+'x');
    await page.getByRole('button',{name:'Save password'}).click(); await notice('setup_error');
    assert.equal(fixture.passwordWrites,0);
    await page.getByLabel('New password (12 characters minimum)').fill(password);
    await page.getByLabel('Confirm password').fill(password);
    await page.getByRole('button',{name:'Save password'}).click(); await notice('password_saved');
    assert.equal(fixture.passwordWrites,1);
    await page.getByRole('button',{name:'Sign out'}).click();
    await page.getByText('Family account sign-in',{exact:true}).click();
    await page.locator('form').filter({has:page.getByRole('button',{name:'Sign in',exact:true})}).locator('input[name=email]').waitFor();
    await consume(token); await notice('expired');
    await login(password); await page.getByRole('heading',{name:fixture.siblings[0],exact:true}).waitFor();
    const first=card(fixture.siblings[0]), second=card(fixture.siblings[1]);
    await first.getByText('Registration confirmation · Needs review',{exact:true}).click();
    await first.locator('input[name=dob]').evaluate(input => { input.value = '2000-01-01'; });
    await first.getByRole('button',{name:'Confirm registration details'}).click(); await notice('registration_changed');
    assert.equal(fixture.confirmations.size, 0);
    await first.getByRole('button',{name:'Confirm registration details'}).click(); await notice('registration_confirmed');
    await first.getByLabel('Choice 1').fill('7');
    await first.getByLabel('Choice 2').fill('7');
    await first.getByLabel('Choice 3').fill('23');
    await first.getByLabel('Jersey size').selectOption('AM');
    await first.getByRole('button',{name:'Save jersey choices'}).click(); await notice('invalid');
    assert.equal(fixture.jerseys.size, 0);
    for(const [i,n] of [7,12,23].entries()) await first.getByLabel('Choice '+(i+1)).fill(String(n));
    await first.getByLabel('Jersey size').selectOption('AM');
    await first.getByRole('button',{name:'Save jersey choices'}).click(); await notice('jersey_saved');
    assert.equal(new URL(page.url()).hash,'#jersey-'+fixture.firstId);
    await page.reload();
    await first.getByText('Ranked choices: 7 · 12 · 23',{exact:false}).waitFor();
    assert.equal(await second.getByText('Ranked choices:',{exact:false}).count(),0);
    assert.deepEqual(fixture.jerseys.get(fixture.firstId).choices,[7,12,23]);
    assert.equal(fixture.jerseys.get(fixture.firstId).jersey_size,'AM');
    assert.equal(fixture.jerseys.size,1);
    assert.equal((await context.request.get(origin+'/api/admin/command-center')).status(),403);
    for(const id of [owner,admin]) {
      const staff=await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await staff.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.fulfill({ status: 204 }));
      try {
        await identity(staff,id);
        const response=await staff.request.get(origin+'/api/admin/command-center');
        assert.equal(response.status(),200); const data=await response.json();
        assert.deepEqual(data.problems,[]);
        const row=data.registrations.find(r=>r.id===fixture.firstId);
        assert.deepEqual(row.jersey.choices,[7,12,23]); assert.equal(row.jersey.jersey_size,'AM'); assert.ok(row.confirmed_at);
        assert.equal(data.registrations.find(r=>r.id===fixture.secondId).jersey,null);
        const mobile = await staff.newPage();
        await mobile.goto(origin + '/admin/athletes?view=jerseys');
        await mobile.getByRole('heading', { name: 'Jersey submissions' }).waitFor();
        await mobile.getByText('1 accepted athletes · updates every minute', { exact: true }).waitFor();
        const submitted = mobile.locator('article').filter({has:mobile.getByText(fixture.siblings[0],{exact:true})});
        await submitted.getByText('Adult M', { exact: true }).waitFor();
        await submitted.getByText('#7 → #12 → #23', { exact: true }).waitFor();
        assert.equal(await mobile.locator('article').filter({has:mobile.getByText(fixture.siblings[1],{exact:true})}).count(),0);
        assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      } finally {await staff.close();}
    }
  } finally {await context.close();}
}
