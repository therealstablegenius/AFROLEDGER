const communitySurvey = {
  id: 'community-priorities-v1',
  title: 'What should AfroLedger build next?',
  questions: [
    {id:'first', title:'Which topic would you most like AfroLedger to cover?', options:[
      'Family history and archives','Reparations news and policy','Kansas City community news','Crypto wallet education'
    ]},
    {id:'second', title:'What would help you use AfroLedger more confidently?', options:[
      'Step-by-step guides','Live workshops','Clearer data-use explanations','More ways to give feedback'
    ]}
  ]
};

function surveysPage(submitted){
  return hero('AfroLedger · Member surveys','Surveys and questionnaires','Choose what you share. Each survey explains who is asking, how the answers will be used, and what you can earn.')+
    '<section class="card content"><h2>'+esc(communitySurvey.title)+'</h2><p><strong>Organizer</strong> AfroLedger</p><p><strong>Purpose</strong> Help us decide which guides and community coverage to build next.</p><p><strong>Data use</strong> AfroLedger stores your choices with your account to limit responses and let you withdraw. The editor sees grouped results. This pilot is for internal planning. Its responses will not be sold or shared with sponsors.</p><p><strong>Reward</strong> No reward is offered on this pilot. Future funded surveys will show the sponsor, reward amount and payout terms, and whether grouped results may be licensed before you opt in.</p><p>Participation is optional. Skipping a survey has no effect on membership or reparations registration.</p></section>'+
    (!me?'<section class="card content">'+signInLink('Sign in to participate')+'</section>':
    submitted?'<form id="survey-withdraw" class="card form"><h2>Response received</h2><p>You can delete your saved answers here.</p><button class="action">Withdraw my response</button></form>':
    '<form id="community-survey" class="card form"><h2>Share your choices</h2>'+
    communitySurvey.questions.map(question=>'<label>'+esc(question.title)+'<select name="'+question.id+'" required><option value="">Choose one</option>'+question.options.map(option=>'<option>'+esc(option)+'</option>').join('')+'</select></label>').join('')+
    '<label><input name="consent" type="checkbox" required> I agree to the data use explained above.</label><button class="primary">Submit answers</button></form>');
}

function surveyEditorSummary(survey){
  return '<section class="card content"><h2>Community priorities survey</h2><p>'+survey.count+' active responses. Results appear after 10 responses. Counts below five are hidden.</p>'+
    survey.questions.map(question=>'<h3>'+esc(question.title)+'</h3><ul>'+question.options.map(option=>'<li>'+esc(option.label)+' · '+(option.count??'Hidden')+'</li>').join('')+'</ul>').join('')+'</section>';
}

const churchStatus={pending:'Awaiting approval',active:'Active',paused:'Paused',open:'Open',closed:'Closed',
  submitted:'Submitted',first_review:'Awaiting second reviewer',verified:'Human verification complete',returned:'Returned',withdrawn:'Withdrawn'};
let selectedChurch='', churchCode=null;
const churchKind=kind=>kind==='attendance'?'In-person service attendance':'Church service or volunteer task';
const churchDate=ms=>new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short'}).format(new Date(ms));
const hiddenField=(name,value)=>'<input type="hidden" name="'+name+'" value="'+esc(value)+'">';
function churchAction(endpoint,fields,label){
  return '<form data-church-action="'+endpoint+'">'+Object.entries(fields).map(([key,value])=>hiddenField(key,value)).join('')+
    '<button class="action" type="submit">'+esc(label)+'</button></form>';
}
function churchIntro(){
  return hero('AfroLedger · Private workspace','Church Portal','A private space for congregations to verify in-person attendance, volunteer service, and community work.')+
    '<section class="card content"><h2>How congregations join</h2><p>A representative requests enrollment while signed in with their member wallet. AfroLedger reviews the congregation request before staff can create events. An approved congregation can assign reviewers and share event codes in person.</p><p>Participation is voluntary. Two distinct authorized reviewers verify a check-in before it can be considered for a future GodKoin reward. Current verification records are private, and token payouts are in development.</p></section>';
}
async function renderChurch(){
  const intro=churchIntro();
  if(!me){main.innerHTML=intro+'<section class="card content"><h2>Private sign-in</h2><p>Sign in to request access to your congregation or check in when you attend in person.</p>'+signInLink('Sign in to the Church Portal')+'</section>';return;}
  main.innerHTML=intro+'<div id="church-workspace" class="stack"><p>Loading your workspace…</p></div>';
  const data=await call('/api/church');
  const element=document.querySelector('#church-workspace');if(!element) return;
  const org=data.churches.find(x=>x.id===selectedChurch)||data.churches[0];
  selectedChurch=org?.id||'';
  const chooser=data.churches.length?'<section class="card content"><h2>Your congregations</h2><label>Congregation <select id="church-select">'+data.churches.map(x=>
    '<option value="'+esc(x.id)+'"'+(x.id===selectedChurch?' selected':'')+'>'+esc(x.name)+' · '+esc(churchStatus[x.status])+'</option>').join('')+'</select></label><div id="church-manage"></div></section>':'';
  const memberCheckins=data.checkins.map(x=>'<div class="between"><div><strong>'+esc(x.title)+'</strong><p>'+esc(x.church)+' · '+esc(churchStatus[x.status])+'</p></div>'+
    churchAction('/api/church/withdraw',{id:x.id},'Withdraw')+'</div>').join('');
  element.innerHTML=chooser+
    '<form class="card form" data-church-action="/api/church/checkin"><h2>Submit an in-person check-in</h2><label>Event code<input name="code" minlength="32" maxlength="32" autocomplete="off" spellcheck="false" required></label><label class="consent"><span><input name="consent" type="checkbox" required> I agree to share my account display name and check-in with this congregation’s reviewers.</span></label><p class="muted">Use the code you received in person. A code records a request for review. It does not award tokens or establish attendance by itself.</p><button class="primary">Request verification</button></form>'+
    '<section class="card content"><h2>My check-ins</h2>'+(memberCheckins||'<p class="muted">No check-ins submitted.</p>')+'</section>'+
    '<form class="card form" data-church-action="/api/church/join"><h2>Request congregation access</h2><label>Congregation name<input name="name" maxlength="120" required></label><label>City and state<input name="city" maxlength="100" required></label><label>Public website (optional)<input name="website" type="url" maxlength="240"></label><label>Your role and public contact reference<textarea name="note" maxlength="1000"></textarea></label><p class="muted">Keep private member records out of this form. The site editor will review your request.</p><button class="primary">Request access</button></form>';
  if(org) await renderChurchManagement(org);
}
async function renderChurchManagement(org){
  if(org.status!=='active'){
    document.querySelector('#church-manage').innerHTML='<p class="muted">'+esc(churchStatus[org.status])+'. Event and review tools become available after approval.</p>';
    return;
  }
  const data=await call('/api/church/manage?id='+encodeURIComponent(org.id));
  const manage=document.querySelector('#church-manage');if(!manage||selectedChurch!==org.id) return;
  const code=churchCode?.churchId===org.id?'<section class="card content" aria-live="polite"><h3>New event code</h3><p>Copy this code now and share it only at the event. It is displayed once.</p><code>'+esc(churchCode.code)+'</code></section>':'';
  const staff=org.owner?'<form class="form" data-church-action="/api/church/staff"><h3>Add a reviewer</h3>'+hiddenField('churchId',org.id)+'<label>Reviewer’s member wallet address<input name="email" maxlength="42" pattern="0x[0-9a-fA-F]{40}" autocomplete="off" spellcheck="false" required></label><p class="muted">Adding a reviewer grants access to this congregation’s private queue. Give access only to people authorized by the congregation.</p><button class="secondary">Grant access</button></form>'+
    data.staff.map(x=>'<div class="between"><span>'+esc(x.email)+'</span>'+churchAction('/api/church/staff/remove',{churchId:org.id,email:x.email},'Remove access')+'</div>').join(''):'';
  const queue=data.queue.map(x=>{
    const eligible=!x.own_check&&!x.reviewed_by_me&&['submitted','first_review'].includes(x.status);
    return '<article class="card content"><strong>'+esc(x.member_name)+'</strong><p>'+esc(x.title)+' · '+esc(churchStatus[x.status])+'</p>'+
      (eligible?'<div class="actions">'+churchAction('/api/church/review',{churchId:org.id,id:x.id,action:'approve'},'Approve')+
        churchAction('/api/church/review',{churchId:org.id,id:x.id,action:'return'},'Return')+'</div>':'')+'</article>';
  }).join('');
  manage.className='stack';
  manage.innerHTML=code+'<form class="form" data-church-action="/api/church/event"><h3>Create an event</h3>'+hiddenField('churchId',org.id)+
    '<label>Event title<input name="title" maxlength="120" required></label><label>Verification type<select name="kind"><option value="attendance">In-person service attendance</option><option value="service">Church service or volunteer task</option></select></label><label>Start time (your device time zone)<input name="starts" type="datetime-local" required></label><label>Check-in window in hours<input name="windowHours" type="number" min="1" max="12" value="3" required></label><button class="primary">Create event and code</button></form>'+
    '<section class="content"><h3>Events</h3>'+(data.events.map(x=>'<div class="between"><div><strong>'+esc(x.title)+'</strong><p>'+esc(churchKind(x.kind))+' · '+esc(churchDate(x.starts))+' · '+esc(churchStatus[x.status])+'</p></div>'+
      (x.status==='open'?churchAction('/api/church/event/close',{churchId:org.id,id:x.id},'Close check-in'):'')+'</div>').join('')||'<p class="muted">No events yet.</p>')+'</section>'+
    '<section class="content"><h3>Private verification queue</h3>'+(queue||'<p class="muted">No check-ins yet.</p>')+'</section>'+staff;
}
async function renderChurchAdmin(){
  if(!me?.editor){main.innerHTML='<p class="card">Editor access is required.</p>';return;}
  main.innerHTML=hero('AfroLedger · Administration','Church Admin','Review requests from congregations and manage portal access.')+'<div id="church-admin-queue" class="stack"></div>';
  const data=await call('/api/editor/churches');
  const queue=document.querySelector('#church-admin-queue');if(!queue) return;
  queue.innerHTML=data.items.map(x=>'<article class="card content"><div class="between"><h2>'+esc(x.name)+'</h2><span class="pill">'+esc(churchStatus[x.status])+'</span></div><p>'+esc(x.city)+' · '+esc(x.email)+'</p>'+
    (x.website?'<p>'+esc(x.website)+'</p>':'')+'<p class="post-body">'+esc(x.request_note)+'</p><div class="actions">'+
    churchAction('/api/editor/churches',{id:x.id,status:x.status==='active'?'paused':'active'},x.status==='active'?'Pause access':'Approve congregation')+'</div></article>').join('')||'<p class="card">No congregation requests yet.</p>';
}

function reparationsRegistration(address){
  return hero('AfroLedger · Early registration','Join AfroLedger','Early registration is open for people interested in AfroLedger’s community and proposed enterprise-funded reparations program.')+
    '<section class="card content"><h2>What you’re signing up for</h2><p>AfroLedger is developing a program for Foundational Black Americans living in the United States who descend from Africans enslaved in the United States. Early registration records your interest. Program criteria, private evidence intake, human review, funding and awards are still pending. Please keep family records and other sensitive documents private.</p><a class="text-link" href="/wallet-create">Create a wallet on AfroLedger</a> · <a class="text-link" href="#wallet">Read the Wallet Guide</a></section>'+
    (me?'<form id="registration-form" class="card form"><h2>'+ (address?'Update your early registration':'Register your interest')+'</h2>' +
      (address?'<p>Your early registration is saved. Wallet ownership has yet to be verified.</p>':'')+
      '<label>Public receiving address<input name="address" value="'+esc(address||'')+'" required pattern="0x[0-9a-fA-F]{40}" maxlength="42" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="wallet-address-help"></label><p id="wallet-address-help">Enter an Ethereum-compatible address you control. It starts with 0x and has 42 characters. Keep your recovery phrase and private key offline and private.</p><label><input type="checkbox" name="consent" required> I agree to AfroLedger storing this address with my account for onboarding and potential future rewards.</label><p>Your address is visible on public blockchains. AfroLedger keeps its link to your account out of public listings. You can update or remove it here.</p><button class="primary">'+(address?'Update wallet address':'Save early registration')+'</button></form>'+
      (address?'<form id="registration-remove" class="card form"><h2>Withdraw early registration</h2><p>This removes your saved registration and wallet address.</p><button class="action">Withdraw registration</button></form>':''):
      '<section class="card content"><h2>How to join</h2><ol><li>Create an Ethereum-compatible wallet or get the public receiving address of one you already control.</li><li>Sign in or create an account to continue registration.</li><li>Back here, enter your public receiving address and save your early registration.</li></ol>'+signInLink('Continue to sign-in')+'</section>');
}

function walletGuide(){
  return hero('AfroLedger · Wallet Guide','Set up your crypto wallet','Learn to create a wallet, prepare to receive AfroKoin and GodKoin, and practice before using real funds.')+
    '<section class="card content"><h2>1. Create a wallet you control</h2><p><a class="text-link" href="/wallet-create">Create a wallet on AfroLedger</a>, or follow these steps if you prefer a separate wallet app.</p><ol><li>Choose an Ethereum-compatible self-custody wallet. Install it from the provider’s official website or verified app-store listing. A hardware wallet is an option if you want a separate device to approve transactions.</li><li>Choose Create wallet and follow the provider’s setup. Use a strong device passcode and keep the app updated.</li><li>Follow the wallet provider’s backup instructions. If it gives you a recovery phrase, keep it offline in a secure place. Anyone who obtains it can control the wallet. AfroLedger will never ask for it or your private key.</li><li>Choose Receive or Copy address and check the full address before saving it. Use a wallet you control directly. Avoid exchange deposit addresses for early registration.</li></ol><a class="text-link" href="#registration">Register with your public address</a></section>'+
    '<section class="card content"><h2>2. Understand the network and the two Koins</h2><p>AfroKoin (AFK) is planned for community commerce and AfroLedger’s proposed reparations program. See the <a href="#economy">AfroKoin genesis reference and formula</a>. GodKoin (GDK) is planned for good deeds approved by human verifiers. Distribution terms and live trading are pending. Early registration does not grant either token.</p><p>Before adding a Koin, verify the network and official token contract address against AfroLedger’s release announcement. Token names and symbols can be copied. Use the network-specific block explorer to check the contract and confirm transactions.</p></section>'+
    '<section class="card content"><h2>3. Practice receiving and sending</h2><ol><li>Use a test network such as Base Sepolia, chain ID 84532, and a practice wallet. Follow the official network documentation and use test funds only. Test tokens have no monetary value.</li><li>Copy a practice receiving address. On the sending wallet, check the network, recipient and amount, then review the fee before confirming a small test transfer.</li><li>Open the transaction in the network’s block explorer. Check whether it succeeded and compare the recipient, token and amount.</li></ol><p>When real awards are available, check the official network and contract first. If your wallet hides the token, use its import feature with the published contract address. An award never requires sharing wallet secrets.</p><p><a class="text-link" href="https://docs.base.org/base-chain/network-information">Base network documentation</a></p></section>'+
    '<section class="card content"><h2>4. Trade only once a market is available</h2><p>Before a trade, check AfroLedger’s published network, token contract and supported venue. On a decentralized exchange, verify both assets and review the quote, liquidity, price impact, slippage, network fee and minimum amount received. Keep enough of the network’s native currency to pay gas. Start with a small transaction and confirm it in the explorer.</p><p>A token approval can let a contract spend from your wallet. Review every approval and signature, limit allowances when possible and revoke approvals you no longer need. Low liquidity can make a trade expensive or impossible. Never follow unsolicited links or pay a fee to unlock a promised award.</p><p><a class="text-link" href="https://ethereum.org/community/support/scams/">Ethereum wallet and scam guidance</a></p></section>'+
    '<section class="card content"><h2>Try a quick check</h2><details><summary>What do I share to receive a Koin?</summary><p>Your public receiving address on the specified network. Keep your recovery phrase and private key secret.</p></details><details><summary>What if two tokens have the same name?</summary><p>Check the network and full contract address against AfroLedger’s official release details before importing or trading.</p></details></section>';
}

import {supplies,scenarios,valueScenario,formatUsd,emissionPreview,businessScenario} from '/economics.js';
const main=document.querySelector('#view');
const afkGenesis = 'Each AFK stands for 1 in 100,000 of AfroLedger’s $14 trillion mission benchmark. That share is a way to track progress against the benchmark. It is not a price or a value, and AfroKoin is not for sale. Progress is measured by enterprise funds actually received, amounts distributed and household outcomes.';
const coinSpaces={
  afrokoin:{
    name:'AfroKoin',
    ticker:'AFK',
    description:'A planned digital currency for people living in the United States who descend from Africans enslaved in the United States.',
    overview:'AfroKoin is the proposed currency for a program serving Foundational Black Americans (FBA) living in the United States. AfroLedger plans to seek enterprise funding for reparations and use its program registry to document verified eligibility. '+afkGenesis,
    uses:[
      'Support a proposed enterprise-funded reparations program for qualifying participants.',
      'Pay participating creators and buy goods or services from participating merchants when checkout is available.',
      'Split an agreed payment among artists, producers, DJs, and other collaborators so each can withdraw their share.'
    ],
    details:'Early registration is open. AfroKoin, enterprise funding and eligibility review are in development. AfroLedger’s registry is intended as the official record for its own program. It does not establish eligibility for a government reparations program or guarantee a payment.',
    registration:true
  },
  godkoin:{
    name:'GodKoin',
    ticker:'GDK',
    description:'A planned digital reward for good deeds that people independently verify.',
    overview:'GodKoin is designed to recognize community service. A person submits a deed for review, two distinct authorized human verifiers sign the reward authorization, and the recipient can claim once against the active AfroLedger evidence approval.',
    uses:[
      'Recognize work such as preserving Black history, mentoring young people, supporting elders, or organizing neighborhood service.',
      'Give community programs a way to document approved awards while keeping the underlying evidence private.',
      'Use Axiom0 to flag missing details or possible duplicates for the human reviewers.'
    ],
    details:'The two-verifier claim process has been rehearsed with test tokens. Live rewards are still in development. Keep private evidence and personal details out of public posts.'
  }
};
const topicList=['Community','FBA','Reparations','Kansas City',...Object.values(coinSpaces).map(space=>space.name)];
const newsTopics=['FBA','Reparations','Kansas City'];
const pages=['ledger','economy','data','registration','wallet','surveys','jobs','jobs-editor','church','church-admin','feed','news','newsletter','kansas','saved','founder','invest','advertise','privacy','editor',...Object.keys(coinSpaces)];
let sponsors=[];
let newsletter={status:'none',ready:false};
let page='', me=null, topic='', newsTopic='', cursor=null, articles=null, noticeTimer;
const esc=(x)=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const initials=(x)=>x.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();
const when=(value)=>new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'America/Chicago'}).format(new Date(value));
const published=(value)=>value?when(value+'T12:00:00Z'):'Reference';
function say(text){
  const node=document.querySelector('#status');
  node.hidden=false;node.textContent=text;clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>{node.hidden=true;},4500);
}
async function call(path,method='GET',data){
  const response=await fetch(path,{method,headers:data?{'content-type':'application/json'}:{},body:data?JSON.stringify(data):undefined});
  const value=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(value.error||'Could not complete this request.');
  return value;
}
function hero(label,title,copy){
  return '<section class="hero"><div class="eyebrow">'+label+'</div><h1>'+title+'</h1><p>'+copy+'</p></section>';
}
function chips(topics,current,attr){
  return '<div class="chips" aria-label="Filter by topic">'+['',...topics].map(x=>'<button type="button" class="chip" '+attr+'="'+esc(x)+'" aria-pressed="'+(current===x)+'">'+esc(x||'All topics')+'</button>').join('')+'</div>';
}
function sponsorship(placement){
  const ad=sponsors.find(item=>item.placement===placement);
  if(!ad) return '';
  return '<aside class="card content sponsor" aria-label="Sponsored placement"><div class="eyebrow">Sponsored · '+esc(ad.sponsor)+'</div><h2>'+esc(ad.headline)+'</h2><p>'+esc(ad.copy)+'</p><a class="text-link" href="'+esc(ad.url)+'" rel="sponsored noopener noreferrer" target="_blank">Visit sponsor</a></aside>';
}
const placementOptions='<option value="community">AfroBook community feed</option><option value="news">AfroNews page</option>';
function signInLink(label='Sign in'){
  return '<a class="text-link" target="_top" href="/signin?return_to='+encodeURIComponent('/#'+page)+'">'+esc(label)+'</a>';
}
function advertise(){
  return hero('AfroBook · Sponsorship','Advertise on AfroBook','Sponsor the community feed or AfroNews with an ad labeled Sponsored.')+
    '<section class="card content"><h2>Sponsorship placements</h2><ul><li><strong>AfroBook community feed.</strong> Introduce a business, event, or community service to people reading the feed.</li><li><strong>AfroNews.</strong> Sponsor a spot on the news page. Sponsored placements are labeled separately from editorial stories.</li></ul><p>The founder reviews each request and agrees on pricing, creative, and dates directly. Placements are based on the page. AfroBook does not use member profiles for ad targeting in this pilot.</p></section>'+
    (me?'<form id="advertise-form" class="card form"><h2>Request a sponsorship</h2><label>Business or organization<input name="organization" autocomplete="organization" maxlength="100" required></label><label>Contact email<input type="email" name="email" autocomplete="email" maxlength="254" required></label><label>Placement<select name="placement">'+placementOptions+'</select></label><label>What would you like to promote?<textarea name="message" maxlength="1200"></textarea></label><button class="primary">Send sponsorship inquiry</button></form>':'<p class="card">'+signInLink('Sign in to submit an inquiry')+'</p>');
}
async function refreshSponsors(){
  sponsors=(await call('/api/sponsors')).items;
}
function newsletterSignup(){
  const status=newsletter.status;
  const line=!me?'Sign in to check newsletter availability and subscribe.':status==='confirmed'?'Your subscription was confirmed. Use the unsubscribe link in any weekly issue to opt out.':
    !newsletter.ready?'Email delivery is being set up. Signup opens when the sender is connected.':
    status==='pending'?'Check your inbox for the confirmation link. You can request a new link after five minutes.':
    'Use the contact email saved with your membership. You’ll receive a link to confirm before any weekly issues are sent.';
  return '<section class="card content" aria-label="Newsletter signup"><div class="eyebrow">Newsletter</div><h2>Get AfroNews Weekly</h2><p>One weekly email with source-linked coverage of Foundational Black American issues, reparations, and Kansas City.</p><p class="muted">'+line+'</p>'+
    (newsletter.ready&&me&&status!=='confirmed'?'<form id="newsletter-form"><button class="primary">'+(status==='pending'?'Resend confirmation':'Email me a confirmation link')+'</button></form>':!me?signInLink():'')+'</section>';
}
function newsletterPage(){
  return hero('AfroNews · Email edition','AfroNews Weekly','A weekly reading list with local reporting, primary sources, and context on reparations.')+newsletterSignup();
}
function story(x){
  return '<article class="card story"><div class="between"><span class="pill">'+esc(x.topic)+'</span><small>'+published(x.published)+'</small></div><h2>'+esc(x.title)+'</h2><p>'+esc(x.summary)+'</p><a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">Read at '+esc(x.source)+'</a></article>';
}
function feedShell(saved,space){
  const title=saved?hero('Your library','Saved posts','Keep useful conversations close. Only you can see your saves.'):
    space?hero('AfroBook · AfroLedger',space.name,space.description):
    hero('Kansas City · Community','Our stories.<br>Our space.','A place to talk, stay informed, and build community around the history that connects us.');
  const useCases=space?'<h3>What it will do</h3><ul>'+space.uses.map(use=>'<li>'+esc(use)+'</li>').join('')+'</ul>':'';
  const overview=space?'<section class="card content"><div class="between"><h2>About '+esc(space.name)+'</h2><span class="pill">In development</span></div><p>'+esc(space.overview)+'</p>'+useCases+'<p>'+esc(space.details)+'</p>'+(space.registration?'<a class="text-link" href="#registration">See reparations registration information</a>':'')+'<a class="text-link" href="#economy">Explore supply and valuation scenarios</a></section>':'';
  if(!me)return title+overview+'<section class="card content"><h2>Join the conversation</h2><p>New to AfroLedger? Start with early registration to learn how to join and set up your wallet.</p><p><a class="primary" href="#registration">Sign up for AfroLedger</a></p><p>Already a member? '+signInLink('Sign in to the discussion')+'.</p></section>';
  const topicInput=space?'<input type="hidden" name="topic" value="'+esc(space.name)+'"><span class="pill">'+esc(space.name)+'</span>':
    '<label>Topic <select name="topic">'+topicList.map(x=>'<option>'+esc(x)+'</option>').join('')+'</select></label>';
  const composer=me&&!saved?'<form class="card compose" id="compose"><div class="compose-head"><span class="avatar" aria-hidden="true">'+esc(initials(me.name))+'</span><strong>Start a conversation</strong></div><textarea name="body" aria-label="Post text" maxlength="1800" placeholder="Share an update or start a discussion…" required></textarea><div class="between">'+topicInput+'<button class="primary">Publish post</button></div></form>':'';
  return title+overview+(!saved&&!space?sponsorship('community'):'')+composer+(!saved&&!space?chips(topicList,topic,'data-feed-topic'):'')+'<section id="posts" class="stack" aria-label="Posts"><p class="card muted">Loading the feed…</p></section><button type="button" class="secondary" id="more" hidden>Load more</button>';
}
function post(item){
  return `<article class="card post" data-post="${esc(item.id)}"><div class="between">
    <div class="author"><span class="avatar" aria-hidden="true">${esc(initials(item.author))}</span><div><strong>${esc(item.author)}</strong><small>${when(item.created)}</small></div></div>
    <span class="pill">${esc(item.topic)}</span></div><p class="post-body">${esc(item.body)}</p>
    <div class="actions"><button class="action" data-action="reaction" aria-pressed="${!!item.liked}">Like · ${item.likes}</button>
    <button class="action" data-action="comments" aria-expanded="false">Replies · ${item.replies}</button>
    <button class="action" data-action="bookmark" aria-pressed="${!!item.saved}">${item.saved?'Saved':'Save'}</button>
    <button class="action" data-action="report">Report</button>${item.mine||me?.editor?'<button class="action warning-link" data-action="delete">Remove</button>':''}
    </div><section class="comment-list" hidden aria-label="Replies"></section></article>`;
}
async function loadFeed(append=false){
  const mode=page, activeTopic=topic;
  const params=new URLSearchParams({saved:mode==='saved'?'1':'0'});
  const filter=coinSpaces[mode]?.name||(mode==='feed'?topic:'');
  if(filter) params.set('topic',filter);
  if(append&&cursor) params.set('after',cursor);
  const data=await call('/api/feed?'+params);
  if(page!==mode||activeTopic!==topic) return;
  const list=document.querySelector('#posts');
  if(!list) return;
  const html=data.items.map(post).join('');
  if(append) list.insertAdjacentHTML('beforeend',html);
  else list.innerHTML=html||'<p class="card empty">'+(mode==='saved'?'Saved posts will appear here.':'There are no posts in this view yet. Start the conversation.')+'</p>';
  cursor=data.after;
  document.querySelector('#more').hidden=!cursor;
}
async function refreshNews(){
  articles=await call('/api/news');
  document.querySelector('#brief-items').innerHTML=articles.items.slice(0,3).map(x=>'<article class="brief-item"><small>'+esc(x.topic)+' · '+esc(x.source)+'</small><a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">'+esc(x.title)+'</a></article>').join('');
}
function newsPage(local=false){
  const items=articles?.items||[];
  const category=local?'Kansas City':newsTopic;
  const listing=items.filter(x=>!category||x.topic===category);
  const header=local?hero('AfroBook · Local','Kansas City','Follow local conversations, civic history, and the work of Kansas City’s Mayor’s Commission on Reparations.'):
    hero('AfroBook · Editorial','AfroNews','Source-linked coverage of Foundational Black American (FBA) issues, reparations, and Kansas City.');
  const last=articles?.lastRun;
  return header+(!local?newsletterSignup()+sponsorship('news'):'')+(local?'<section class="card content"><h2>From the city</h2><p>Kansas City established its Mayor’s Commission on Reparations to develop proposals for addressing past harms. Its work covers housing, economic development, health, education, and criminal justice.</p><a class="text-link" href="https://www.kcmo.gov/programs-initiatives/reparations" target="_blank" rel="noopener noreferrer">Visit the official commission page</a></section>':chips(newsTopics,newsTopic,'data-news-topic')+
    '<p class="muted">'+(last?'Last editorial check: '+when(last.checked)+'. '+esc(last.note):'Source library · awaiting the first scheduled editorial check.')+'</p>')+
    '<section class="stack" aria-label="Article links">'+(listing.map(story).join('')||'<p class="card muted">No articles are available in this view yet.</p>')+'</section>';
}
function ledgerHome(){
  const coinSummary=Object.entries(coinSpaces).map(([route,coin])=>
    '<article class="content"><h3>'+esc(coin.name)+' ('+esc(coin.ticker)+')</h3><p>'+esc(coin.overview)+'</p><a class="text-link" href="#'+route+'">Explore '+esc(coin.name)+'</a></article>').join('');
  return '<section class="hero"><div class="eyebrow">AfroLedger · Community Portal</div><h1>Kansas City’s Home for Black Community, Careers, and Shared History.</h1><p>Connect with neighbors on AfroBook, discover local jobs and church events, explore our living ancestry archive, and earn rewards with AfroKoin — all in one place.</p><div class="hero-cta"><a class="hero-btn join" target="_top" href="/signin?return_to=%2F%23feed">Join AfroBook Free</a><a class="hero-btn explore" href="#kansas">Explore Kansas City Hub</a></div></section>'+
    '<section class="card content" aria-labelledby="coin-overview"><h2 id="coin-overview">What are AfroKoin and GodKoin?</h2>'+coinSummary+'<a class="text-link" href="#registration">See reparations registration information</a><p class="muted">Both coins are in development. The pilot uses test tokens.</p></section>'+
    '<section class="card content"><h2>The Nucleus marketplace</h2><p>Spend AfroKoin and GodKoin with Black-owned merchants. Goods and services, NFTs and digital assets, and token trading.</p><a class="text-link" href="https://nucleus.afroledger.org">Open The Nucleus</a></section>'+
    '<section class="card content"><h2>AfroBook</h2><p>Join community conversations and follow AfroNews coverage of Foundational Black American issues, reparations, and Kansas City.</p><a class="text-link" href="#feed">Open AfroBook</a></section>'+
    '<section class="card content"><h2>Private records</h2><p>The ancestry archive is a separate backend. AfroBook posts and profiles are stored off-chain. AfroLedger is designed to record cryptographic commitments for approved evidence.</p><a class="text-link" href="#data">Explore Data &amp; Standards</a></section>';
}
const jobLabels={interest:'Accepting interest',open:'Open assignment',closed:'Closed',received:'Received',in_review:'In review',contacted:'Contacted'};
function jobOptions(statuses,current){
  return statuses.map(status=>'<option value="'+status+'"'+(status===current?' selected':'')+'>'+esc(jobLabels[status])+'</option>').join('');
}
function jobCard(job,application){
  const status=application?'<p><strong>Your application</strong> '+esc(jobLabels[application.status])+'</p>':'';
  const apply=application?'':!me?signInLink('Sign in to apply'):
    '<details><summary>'+ (job.status==='interest'?'Express interest':'Apply') +'</summary><form class="form" data-job-application><input type="hidden" name="jobId" value="'+esc(job.id)+'"><label>Relevant experience<textarea name="experience" maxlength="1500" required></textarea></label><label>Typical availability<textarea name="availability" maxlength="350" required></textarea></label><p class="muted">The editor will see your account name and membership contact email. Keep sensitive personal information and supporting evidence out of this form.</p><button class="primary">Submit application</button></form></details>';
  return '<article class="card content"><div class="between"><h2>'+esc(job.title)+'</h2><span class="pill">'+esc(jobLabels[job.status])+'</span></div><p>'+esc(job.description)+'</p><p><strong>Qualifications</strong> '+esc(job.qualifications)+'</p><p><strong>Work schedule</strong> '+esc(job.hours)+'</p><p><strong>Pay</strong> '+esc(job.compensation)+'</p><p><strong>Pay schedule</strong> '+esc(job.pay_schedule)+'</p>'+status+apply+'</article>';
}
async function renderJobs(){
  main.innerHTML=hero('AfroLedger · Human review','Human-in-the-Loop Jobs Board','Apply to help review evidence, verify good deeds, and check records for AfroLedger.')+
    '<section class="card content"><h2>How assignments work</h2><p>Open assignments have a posted work schedule and pay terms. Interest listings build a candidate pool for planned work. Proposed hours and rates are planning figures. An application is reviewed by a person and does not guarantee an assignment.</p>'+(me?.editor?'<a class="text-link" href="#jobs-editor">Open Jobs Editor</a>':'')+'</section><div id="job-list" class="stack" aria-live="polite"><p class="muted">Loading listings…</p></div>';
  const [list,applications]=await Promise.all([call('/api/jobs'),me?call('/api/jobs/mine'):{items:[]}]);
  const element=document.querySelector('#job-list');if(!element) return;
  const byJob=new Map(applications.items.map(x=>[x.job_id,x]));
  const listed=new Set(list.items.map(x=>x.id));
  const closed=applications.items.filter(x=>!listed.has(x.job_id)).map(x=>'<li>'+esc(x.title)+' · '+esc(jobLabels[x.status])+'</li>').join('');
  element.innerHTML=(list.items.map(job=>jobCard(job,byJob.get(job.id))).join('')||'<p class="card">No listings are open right now.</p>')+
    (closed?'<section class="card content"><h2>Applications for other listings</h2><ul>'+closed+'</ul></section>':'');
}
async function renderJobsEditor(){
  if(!me?.editor){main.innerHTML='<p class="card">Editor access is required.</p>';return;}
  main.innerHTML=hero('AfroLedger · Administration','Jobs Editor','Post review work and manage applications.')+
    '<form id="job-listing-form" class="card form"><h2>Publish a verification job</h2><label>Job title<input name="title" maxlength="110" required></label><label>Responsibilities<textarea name="description" maxlength="1400" required></textarea></label><label>Qualifications<textarea name="qualifications" maxlength="1000" required></textarea></label><label>Work schedule<input name="hours" maxlength="250" required></label><label>Pay amount or range<input name="compensation" maxlength="150" required></label><label>Pay schedule<input name="paySchedule" maxlength="200" required></label><label>Listing status<select name="status">'+jobOptions(['interest','open'],'interest')+'</select></label><p class="muted">Use Open assignment only when budget, pay terms, and work arrangements have been approved.</p><button class="primary">Publish listing</button></form><div id="jobs-queue" class="stack"></div>';
  const data=await call('/api/editor/jobs');
  const queue=document.querySelector('#jobs-queue');if(!queue) return;
  const form=(id,endpoint,options,status)=>'<form class="inline" data-job-status="'+endpoint+'"><input type="hidden" name="id" value="'+esc(id)+'"><label>Status <select name="status">'+jobOptions(options,status)+'</select></label><button class="secondary">Save</button></form>';
  const listings=data.jobs.map(job=>'<div class="between"><strong>'+esc(job.title)+'</strong>'+form(job.id,'listing',['interest','open','closed'],job.status)+'</div>').join('');
  const applications=data.applications.map(x=>'<article class="card content"><h3>'+esc(x.title)+'</h3><p>'+esc(x.applicant_name)+' · '+esc(x.contact_email)+'</p><p class="post-body">'+esc(x.experience)+'</p><p><strong>Availability</strong> '+esc(x.availability)+'</p>'+form(x.id,'application',['received','in_review','contacted','closed'],x.status)+'</article>').join('');
  queue.innerHTML='<section class="card content"><h2>Listings</h2>'+listings+'</section><section class="stack"><h2>Applications</h2>'+(applications||'<p class="card">No applications yet.</p>')+'</section>';
}
function economyPage(){
  return hero('AfroLedger · Economic development','Koin Economics','Explore supply and business scenarios for AfroKoin and GodKoin before launch.')+
    '<section class="card content"><h2>AfroKoin genesis reference</h2><p>'+esc(afkGenesis)+'</p><p><a href="https://nucleus.afroledger.org/benchmark">How the $14 trillion benchmark is calculated</a>. The $14 trillion target is a project goal. Funds received, treasury reserves and distributions to members must be measured separately. This reference applies only to AfroKoin.</p></section>'+
    '<section class="card content"><h2>Fractional AfroKoin units</h2><p>AfroKoin can be divided into very small units. 0.1 AFK is 1 in 1 million of the benchmark, 0.01 AFK is 1 in 10 million, and 0.00000001 AFK is 1 in 10 trillion. These are shares of the mission benchmark, not prices. The 25-member Genesis Group uses test koins only, and nothing is for sale.</p></section>'+
    '<section class="card content"><h2>Build an economy that serves people</h2><p>AfroLedger’s operating model explores merchant services, community commerce, and AfroBook sponsorships. Some future uses could include supporting local businesses and funding community initiatives through disclosed budgets. GodKoin is intended to reward good deeds approved by human verifiers. The earlier economic engine models accounting for commerce, payroll, grants, investments, and refunds.</p><p>Operating revenue, treasury balances, and token market value are separate figures. The scenarios give token holders no entitlement to business revenue.</p></section>'+
    '<section class="card content" hidden><h2>Valuation calculator</h2><p>Enter an assumed token price or fully diluted valuation. Results are arithmetic scenarios. A token’s actual price depends on market trades, and reported value does not tell you how much could be sold at that price.</p><form id="valuation-form" class="form"><label>Coin<select name="coin"><option value="AFK">AfroKoin (AFK)</option><option value="GDK">GodKoin (GDK)</option></select></label><label>Supply scenario<select name="cap"></select></label><label>Input type<select name="mode"><option value="price">Hypothetical USD per coin</option><option value="fdv">Hypothetical fully diluted value in USD</option></select></label><label>USD amount<input name="amount" inputmode="decimal" maxlength="33" placeholder="Enter an assumption" required></label><label>Circulating units (optional)<input name="circulation" inputmode="decimal" maxlength="43"></label><label>Units held (optional)<input name="holdings" inputmode="decimal" maxlength="43"></label><div class="chips"><button class="primary">Calculate valuation</button><button type="button" class="secondary" id="historical-gdk">Load earlier GodKoin example</button></div></form><div id="valuation-results" class="content" aria-live="polite"></div></section>'+
    '<section class="card content"><h2>Bitcoin-style issuance model</h2><p>Bitcoin creates new units as block subsidies under proof-of-work consensus and halves the subsidy every 210,000 blocks. The earlier Koin contracts on Base use fixed genesis supply and prefunded distributions. They do not mine blocks or halve issuance. A comparable mining model would require its own network and agreement on how a mined supply would fund human-verified GodKoin awards.</p><p>The table below simulates a starting subsidy sized to keep total issuance within the selected cap, then halves it every 210,000 blocks. It is a design scenario with no connection to any deployed contract.</p><div id="emission-results"></div><p><a href="https://bitcoin.org/en/halving" target="_blank" rel="noopener noreferrer">Read how Bitcoin’s halving works</a></p></section>'+
    '<section class="card content"><h2>36-month business scenario</h2><p>Adjusts member growth, merchant activity, and the service fee using the original early-stage scenarios. These are illustrative gross platform fees before costs. Sponsorship revenue is outside this model.</p><label>Operating assumptions <select id="business-scenario">'+Object.keys(scenarios).map(name=>'<option>'+esc(name)+'</option>').join('')+'</select></label><div id="business-results"></div></section>';
}
function economyTable(headers,rows){
  return '<div class="table-scroll"><table class="economy-table"><thead><tr>'+headers.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function renderEmissions(cap){
  const {rows}=emissionPreview(cap);
  document.querySelector('#emission-results').innerHTML=economyTable(
    ['First block','Reward per block','Total units after era (whole units)'],
    rows.map(x=>[x.firstBlock.toLocaleString('en-US'),x.subsidy,x.cumulative]));
}
function setSupplyOptions(){
  const form=document.querySelector('#valuation-form');
  const options=supplies[form.elements.coin.value];
  form.elements.cap.innerHTML=Object.entries(options).map(([cap,label])=>'<option value="'+cap+'">'+esc(label)+'</option>').join('');
  renderEmissions(form.elements.cap.value);
}
function renderBusiness(){
  const {start,growth,spend,networkShare,fee,years}=businessScenario(document.querySelector('#business-scenario').value);
  const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
  const pct=x=>new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:2}).format(x);
  document.querySelector('#business-results').innerHTML='<p>'+start.toLocaleString('en-US')+' starting members · '+pct(growth-1)+' monthly growth · 65% active · '+usd.format(spend)+' monthly spending per active member · '+pct(networkShare)+' routed through merchants · '+pct(fee)+' service fee.</p>'+
    economyTable(['Year','Members at year end','Merchant volume','Gross platform fees'],years.map(x=>[x.year,x.members.toLocaleString('en-US'),usd.format(x.commerce),usd.format(x.revenue)]));
}
function dataStandards(){
  return hero('AfroLedger · Data governance','Data &amp; Standards','What we collect, how evidence can be checked, and what must be in place before university or industry research begins.')+
    '<section class="card content"><h2>What we collect and why</h2><ul><li><strong>Historical ancestry evidence.</strong> Names, dates, places, possible family relationships, archival citations, and supporting records. These help researchers trace lineages and distinguish documented connections from hypotheses.</li><li><strong>AfroBook activity.</strong> Profiles, posts, and interactions support the community. They stay in the private application and are outside the research intake.</li><li><strong>Proposed health research.</strong> Study-specific information would come through separate opt-in enrollment under an approved protocol. This preview does not collect health research data.</li></ul></section>'+
    '<section class="card content"><h2>How an evidence claim can be checked</h2><ol><li><strong>Record the source.</strong> Document the citation, repository or archival reference, how and when it was obtained, and any source-use restrictions.</li><li><strong>Preserve and review.</strong> Save an encrypted copy where permitted, record its checksum, and route the record to an authorized human reviewer. Axiom0 flags documentation gaps for follow-up.</li><li><strong>Verify the approved revision.</strong> Rebuild its cryptographic commitment from the stored evidence and check the attached documents against their recorded checksums. A reviewer can compare the rebuilt value with a separately obtained registry commitment after anchoring.</li></ol><p>Verification shows which bytes and version were reviewed. Historical claims still require source evaluation and documented reasoning.</p></section>'+
    '<section class="card content"><h2>University and industry review</h2><p>Research partners should agree on a study protocol, a versioned data dictionary, applicable human-subjects review, consent and withdrawal procedures, access rules, retention, and incident response before collection. Industry collaboration and commercial uses need explicit disclosure and authorization under the study terms.</p><p><strong>Status:</strong> Pilot integrity checks and provenance fields are available in the ancestry backend. External certification, research consent enrollment, and production security assessment are pending.</p><ul><li><a href="https://www.hhs.gov/ohrp/regulations-and-policy/regulations/45-cfr-46/index.html" target="_blank" rel="noopener noreferrer">HHS human-subjects protections</a></li><li><a href="https://sharing.nih.gov/data-management-and-sharing-policy" target="_blank" rel="noopener noreferrer">NIH data management and sharing policy</a></li><li><a href="https://www.nist.gov/cyberframework" target="_blank" rel="noopener noreferrer">NIST Cybersecurity Framework</a></li><li><a href="https://www.w3.org/TR/prov-overview/" target="_blank" rel="noopener noreferrer">W3C provenance overview</a></li></ul></section>';
}
function founder(){
  return hero('AfroBook · Founder','Howard Rice','Kansas City technology entrepreneur and founder of AfroBook.')+
    '<section class="card content"><div class="founder-head"><span class="avatar" aria-hidden="true">HR</span><div><h2>Howard Rice</h2><p class="muted">Founder · Kansas City, Missouri</p></div></div><p>Howard Rice founded AfroBook to give people a place to connect, discuss shared history, and follow local issues. His civic experience includes work in the Kansas City Clerk’s Office and service as secretary for the Mayor’s Commission on Reparations.</p><p>His work also includes Blueback Radio and AfroLedger, a project for documenting ancestry and preserving source records.</p><a class="text-link" href="#invest">Partner with AfroBook</a></section>';
}
function investors(){
  return hero('AfroBook · Early stage','Build with us.','We’re seeking conversations with strategic partners for the AfroBook company. AfroKoin and GodKoin are not for sale and are not part of any investment. Our long-term goal is one million members.')+
  '<section class="card content"><h2>What investment would support</h2><ul><li>Privacy and security engineering, account recovery, and moderation.</li><li>A Kansas City pilot with local creators and community organizations.</li><li>AfroNews editorial operations and expansion into additional cities.</li></ul><h2>How we’ll measure progress</h2><p>Start with a local pilot, then track returning members, active contributors, referral conversions, and moderation response times before expanding. One million members is a goal.</p><p>We’re collecting interest for introductory conversations. Financing terms and traction figures have yet to be published.</p></section>'+
  (me?'<form id="invest-form" class="card form"><h2>Partner inquiry</h2><p class="muted">Your contact details go to the AfroBook founder’s review queue.</p><label>Name<input name="name" maxlength="100" required autocomplete="name"></label><label>Email<input name="email" type="email" maxlength="254" required autocomplete="email"></label><label>What would you like to discuss?<textarea name="message" maxlength="1200"></textarea></label><button class="primary">Send inquiry</button></form>':'<p class="card">'+signInLink('Sign in to submit a private inquiry')+'</p>');
}
function privacy(){
  return hero('AfroBook · Account','Privacy controls','Know who can see what you share.')+
  '<section class="card content"><h2>Your information</h2><ul><li>AfroLedger information and news are public. Sign in to read or post in the community.</li><li>Your saved posts are tied to your sign-in. You can remove your own posts from the feed.</li><li>Investor inquiries and reported posts are available to the editor.</li><li>External news links open the publisher’s site. This preview does not load remote images or ad trackers.</li></ul><p>Keep ancestry records, health information, and other sensitive documents out of the social feed.</p>'+(me?'<p>Signed in as '+esc(me.name)+'. <a class="text-link" href="/signout">Sign out</a></p>':'')+'</section>';
}
async function editor(){
  if(!me?.editor){main.innerHTML='<p class="card">Editor access is required.</p>';return;}
  main.innerHTML=hero('AfroBook · Admin','Editor desk','Review investor inquiries and community reports. Add verified links to AfroNews.')+
    '<form id="news-form" class="card form"><h2>Add a source link</h2><label>Headline<input name="title" required maxlength="180"></label><label>Publisher<input name="source" required maxlength="80"></label><label>Article URL<input name="url" type="url" required maxlength="1300"></label><label>Publication date<input name="published" type="date" required></label><label>Topic<select name="topic">'+newsTopics.map(x=>'<option>'+esc(x)+'</option>').join('')+'</select></label><label>Short summary<textarea name="summary" required maxlength="450"></textarea></label><button class="primary">Publish link</button></form><section id="queue" class="stack"></section>';
  main.insertAdjacentHTML('beforeend','<form id="sponsor-form" class="card form"><h2>Publish a sponsor</h2><label>Placement<select name="placement">'+placementOptions+'</select></label><label>Sponsor<input name="sponsor" maxlength="100" required></label><label>Headline<input name="headline" maxlength="120" required></label><label>Ad text<textarea name="copy" maxlength="300" required></textarea></label><label>Website<input type="url" name="url" maxlength="1300" required></label><button class="primary">Publish sponsorship</button></form>');
  const [data,weekly,registration,survey]=await Promise.all([call('/api/editor'),call('/api/editor/newsletter'),call('/api/editor/registration'),call('/api/editor/surveys')]);
  const queue=document.querySelector('#queue');
  if(!queue) return;
  const active=sponsors.map(ad=>'<div class="between"><span>'+esc(ad.sponsor)+' · '+esc(ad.placement)+'</span><button type="button" class="action" data-pause-sponsor="'+esc(ad.placement)+'">Pause placement</button></div>').join('');
  const leads=data.advertisers.map(x=>'<article class="content"><strong>'+esc(x.organization)+'</strong><p>'+esc(x.email)+' · '+esc(x.placement)+'</p><p class="post-body">'+esc(x.message)+'</p></article>').join('');
  const issue=weekly.edition;
  const edition=issue?'<p><strong>'+esc(issue.subject)+'</strong> · '+esc(issue.week)+' · '+esc(issue.status)+'</p><p class="post-body">'+esc(issue.intro)+'</p>'+issue.stories.map(story).join(''):'<p class="muted">No weekly issue has been drafted yet.</p>';
  queue.innerHTML=surveyEditorSummary(survey)+'<section class="card content"><h2>Early registration</h2><p>'+registration.total+' active early registrations.</p></section><section class="card content"><h2>AfroNews Weekly</h2><p>'+weekly.confirmed+' confirmed signups recorded. '+(weekly.deliveryReady?'Sender connected.':'Sender setup pending.')+'</p>'+edition+'</section><section class="card content"><h2>Active sponsorships</h2>'+(active||'<p class="muted">No active sponsorships.</p>')+'</section><section class="card content"><h2>Sponsorship inquiries</h2>'+(leads||'<p class="muted">No sponsorship inquiries yet.</p>')+'</section><section class="card content"><h2>Investor inquiries</h2>'+(data.interest.map(x=>'<div><strong>'+esc(x.name)+'</strong><p>'+esc(x.email)+'</p><p class="post-body">'+esc(x.message)+'</p></div>').join('')||'<p class="muted">No inquiries yet.</p>')+'</section>'+
    '<section class="card content"><h2>Reported posts</h2>'+(data.reports.map(x=>'<article data-post="'+esc(x.post_id)+'" class="content"><p class="post-body">'+esc(x.body)+'</p><p class="muted">Report: '+esc(x.reason)+'</p><div><button class="action warning-link" data-action="delete">Remove post</button></div></article>').join('')||'<p class="muted">No reports yet.</p>')+'</section>';
}
async function render(){
  page=pages.includes(location.hash.slice(1))?location.hash.slice(1):'ledger';
  cursor=null;
  for(const a of document.querySelectorAll('[data-view]')){
    if(a.dataset.view===page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  }
  try{
    if(page==='feed'||page==='saved'||coinSpaces[page]){
      main.innerHTML=feedShell(page==='saved',coinSpaces[page]);if(me) await loadFeed();return;
    }
    if(page==='news'||page==='kansas'){main.innerHTML=newsPage(page==='kansas');return;}
    if(page==='economy'){main.innerHTML=economyPage();setSupplyOptions();renderBusiness();return;}
    if(page==='church'){await renderChurch();return;}
    if(page==='church-admin'){await renderChurchAdmin();return;}
    if(page==='jobs'){await renderJobs();return;}
    if(page==='jobs-editor'){await renderJobsEditor();return;}
    if(page==='registration'){
      main.innerHTML='<p class="card" role="status">Loading registration…</p>';
      const record=me?await call('/api/registration'):null;
      if(page==='registration')main.innerHTML=reparationsRegistration(record?.address);
      return;
    }
    if(page==='surveys'){
      main.innerHTML='<p class="card" role="status">Loading surveys…</p>';
      const survey=me?await call('/api/surveys/community'):null;
      if(page==='surveys')main.innerHTML=surveysPage(survey?.submitted);
      return;
    }
    if(page==='wallet'){main.innerHTML=walletGuide();return;}
    if(page==='data'){main.innerHTML=dataStandards();return;}
    if(page==='ledger'){main.innerHTML=ledgerHome();return;}
    if(page==='founder'){main.innerHTML=founder();return;}
    if(page==='invest'){main.innerHTML=investors();return;}
    if(page==='advertise'){main.innerHTML=advertise();return;}
    if(page==='newsletter'){main.innerHTML=newsletterPage();return;}
    if(page==='privacy'){main.innerHTML=privacy();return;}
    await editor();
  }catch(err){say(err.message);}
}
async function comments(node,id){
  const panel=node.querySelector('.comment-list');
  const result=await call('/api/posts/'+id+'/comments');
  panel.innerHTML=result.items.map(x=>'<article class="comment"><strong>'+esc(x.author)+'</strong><p class="post-body">'+esc(x.body)+'</p></article>').join('')+
    '<form class="comment-form"><label for="reply-'+id+'">Write a reply</label><div class="inline"><input id="reply-'+id+'" name="body" maxlength="600" required><button class="primary">Reply</button></div></form>';
}
main.addEventListener('click',async(event)=>{
  const btn=event.target.closest('button');
  if(!btn) return;
  const article=btn.closest('[data-post]'),action=btn.dataset.action;
  try{
    if(btn.id==='historical-gdk'){
      const form=document.querySelector('#valuation-form');
      form.elements.coin.value='GDK';
      setSupplyOptions();
      form.elements.mode.value='fdv';
      form.elements.amount.value='30000000000000';
      form.elements.circulation.value='';
      form.elements.holdings.value='1000';
      form.requestSubmit();
      return;
    }
    if(btn.dataset.pauseSponsor){
      await call('/api/editor/sponsors?placement='+encodeURIComponent(btn.dataset.pauseSponsor),'DELETE');
      await refreshSponsors();await render();say('Sponsorship paused.');return;
    }
    if(btn.id==='more'){btn.disabled=true;await loadFeed(true);return;}
    if(btn.hasAttribute('data-feed-topic')){topic=btn.dataset.feedTopic;await render();document.querySelector('[data-feed-topic][aria-pressed=true]')?.focus();return;}
    if(btn.hasAttribute('data-news-topic')){newsTopic=btn.dataset.newsTopic;await render();document.querySelector('[data-news-topic][aria-pressed=true]')?.focus();return;}
    if(!article||!action) return;
    const id=article.dataset.post,path='/api/posts/'+id;
    if(action==='comments'){
      const expanded=btn.getAttribute('aria-expanded')==='true';
      article.querySelector('.comment-list').hidden=expanded;
      btn.setAttribute('aria-expanded',String(!expanded));
      if(!expanded) await comments(article,id);
      return;
    }
    if(action==='report'){
      const reason=window.prompt('Why are you reporting this post?');
      if(!reason?.trim())return;
      await call(path+'/report','POST',{reason});say('Report sent to the editor.');return;
    }
    if(action==='delete'){
      if(!window.confirm('Remove this post and its replies?'))return;
      await call(path,'DELETE');await render();say('Post removed.');return;
    }
    const on=btn.getAttribute('aria-pressed')==='true';
    btn.disabled=true;
    await call(path+'/'+action,on?'DELETE':'PUT');
    if(action==='bookmark'&&on&&page==='saved'){await loadFeed();return;}
    btn.setAttribute('aria-pressed',String(!on));
    if(action==='bookmark') btn.textContent=on?'Save':'Saved';
    else btn.textContent='Like · '+(Number(btn.textContent.split('·')[1])+(on?-1:1));
  }catch(err){say(err.message);}finally{btn.disabled=false;}
});
main.addEventListener('change',event=>{
  const input=event.target;
  if(input.id==='church-select'){selectedChurch=input.value;churchCode=null;render();return;}
  if(input.id==='business-scenario'){renderBusiness();return;}
  if(input.form?.id!=='valuation-form') return;
  if(input.name==='coin') setSupplyOptions();
  if(input.name==='cap') renderEmissions(input.value);
  document.querySelector('#valuation-results').replaceChildren();
});
main.addEventListener('submit',async(event)=>{
  event.preventDefault();
  const form=event.target,data=Object.fromEntries(new FormData(form)),button=form.querySelector('button');
  button.disabled=true;
  try{
    if(form.dataset.churchAction){
      let endpoint=form.dataset.churchAction, method='POST';
      if(endpoint==='/api/church/staff/remove'){endpoint='/api/church/staff';method='DELETE';}
      if(endpoint==='/api/editor/churches') method='PUT';
      if(endpoint==='/api/church/checkin') data.consent=data.consent==='on';
      if(endpoint==='/api/church/event'){
        data.starts=Date.parse(data.starts);data.windowHours=Number(data.windowHours);
      }
      const response=await call(endpoint,method,data);
      if(endpoint==='/api/church/join')selectedChurch=response.id;
      if(response.code)churchCode={churchId:data.churchId,code:response.code};
      await render();
      if(response.code)churchCode=null;
      say(response.code?'Event created. Copy the check-in code from the page.':'Church portal updated.');
    }
    else if(form.hasAttribute('data-job-application')){
      await call('/api/jobs/apply','POST',data);await render();say('Application received.');
    }
    else if(form.id==='job-listing-form'){
      await call('/api/editor/jobs','POST',data);await render();say('Listing published.');
    }
    else if(form.dataset.jobStatus){
      await call('/api/editor/jobs/'+form.dataset.jobStatus,'PUT',data);await render();say('Status saved.');
    }
    else if(form.id==='valuation-form'){
      const result=valueScenario(data);
      document.querySelector('#valuation-results').innerHTML=economyTable(['Measure','Hypothetical result'],[
        ['Price per coin',result.price===0n&&result.fdv>0n?'Less than $0.00000001':formatUsd(result.price)],
        ['Fully diluted valuation',formatUsd(result.fdv)],
        ['Market capitalization at entered circulation',formatUsd(result.marketCap)],
        ['Value of entered holdings',formatUsd(result.position)]
      ]);
    }
    else if(form.id==='compose'){await call('/api/feed','POST',data);form.reset();topic='';await render();say('Post published.');}
    else if(form.id==='community-survey'){
      await call('/api/surveys/community','PUT',{first:data.first,second:data.second,consent:data.consent==='on'});
      await render();say('Survey response saved.');
    }
    else if(form.id==='survey-withdraw'){
      await call('/api/surveys/community','DELETE');await render();say('Survey response withdrawn.');
    }
    else if(form.id==='registration-form'){
      await call('/api/registration','PUT',{address:data.address.trim(),consent:data.consent==='on'});
      await render();say('Early registration saved.');
    }
    else if(form.id==='registration-remove'){
      await call('/api/registration','DELETE');await render();say('Early registration withdrawn.');
    }
    else if(form.id==='newsletter-form'){
      newsletter=await call('/api/newsletter','POST',{});
      await render();say(newsletter.status==='confirmed'?'Subscription already confirmed.':'Check your inbox for the confirmation link.');
    }
    else if(form.id==='advertise-form'){await call('/api/advertise','POST',data);form.reset();say('Sponsorship inquiry saved for the founder.');}
    else if(form.id==='sponsor-form'){await call('/api/editor/sponsors','POST',data);await refreshSponsors();await render();say('Sponsorship published.');}
    else if(form.id==='invest-form'){await call('/api/investors','POST',data);form.reset();say('Inquiry saved for the founder.');}
    else if(form.id==='news-form'){await call('/api/editor/news','POST',{items:[data],note:'Editor updated the source library.'});form.reset();await refreshNews();say('AfroNews link saved.');}
    else if(form.classList.contains('comment-form')){
      const article=form.closest('[data-post]'),id=article.dataset.post;
      await call('/api/posts/'+id+'/comments','POST',data);await comments(article,id);
      const replies=article.querySelector('[data-action=comments]');
      replies.textContent='Replies · '+(Number(replies.textContent.split('·')[1])+1);
      article.querySelector('.comment-form input')?.focus();say('Reply posted.');
    }
  }catch(err){say(err.message);}finally{button.disabled=false;}
});
document.querySelector('#account').onclick=()=>{if(me)location.hash='privacy';else window.top.location.href='/signin?return_to='+encodeURIComponent('/#'+page);};
window.addEventListener('hashchange',()=>{window.scrollTo(0,0);render();});
async function start(){
  try{
    const profile=await call('/api/me');
    me=profile.authenticated===false?null:profile;
    document.querySelector('#account').textContent=me?initials(me.name):'Sign in';
    document.querySelector('#editor-link').hidden=!me?.editor;
    document.querySelector('#jobs-editor-link').hidden=!me?.editor;
    document.querySelector('#church-admin-link').hidden=!me?.editor;
  }catch(err){say(err.message);}
  await Promise.all([refreshSponsors(),me?call('/api/newsletter').then(value=>{newsletter=value;}):null]).catch(err=>say(err.message));
  const pendingNews=refreshNews().catch(err=>say(err.message));
  await render();
  await pendingNews;
  if(page==='news'||page==='kansas') await render();
}
start();
