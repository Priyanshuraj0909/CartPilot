import { render,screen,fireEvent,waitFor } from '@testing-library/react';
import { AccountGate } from '../src/components/AccountGate';
import { AccountSettings } from '../src/pages/AccountSettings';
import { Shell } from '../src/components/layout/Shell';
import { StoreManagement } from '../src/components/StoreManagement';
import { StoreProvider } from '../src/hooks/useStore';
import { vi,it,expect,afterEach } from 'vitest';
afterEach(()=>{vi.unstubAllEnvs();sessionStorage.clear();});
it('labels signup fields and lets merchants reveal their password',async()=>{
 vi.stubEnv('VITE_REQUIRE_AUTH','true');
 global.fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({required:true})});
 render(<AccountGate><p>Private workspace</p></AccountGate>);
 fireEvent.click(await screen.findByRole('button',{name:'Create account'}));
 const store=screen.getByLabelText('Store name');
 fireEvent.change(store,{target:{value:'My merchant store'}});
 expect(store).toHaveValue('My merchant store');
 expect(store).toHaveAttribute('aria-describedby','auth-store-help');
 const password=screen.getByLabelText('Password');
 expect(password).toHaveAttribute('type','password');
 fireEvent.click(screen.getByRole('button',{name:'Show password'}));
 expect(password).toHaveAttribute('type','text');
 fireEvent.click(screen.getByRole('button',{name:'Hide password'}));
 expect(password).toHaveAttribute('type','password');
 expect(screen.getByRole('heading',{name:'Start your next chapter.'})).toBeInTheDocument();
});
it('signs in and revokes the session on logout',async()=>{
 vi.stubEnv('VITE_REQUIRE_AUTH','true');sessionStorage.setItem('cartpilot-token','opaque-test-token');
 const fetch=vi.fn(async(input:RequestInfo|URL)=>{
  const path=String(input);
  if(path.includes('/api/v1/auth/me'))return {ok:true,json:async()=>({id:1})} as Response;
  if(path.includes('/api/v1/auth/logout'))return {ok:true,json:async()=>({logged_out:true})} as Response;
  if(path.includes('/api/v1/health/detailed'))return {ok:true,json:async()=>({status:'ok'})} as Response;
  if(path.includes('/api/v1/merchants'))return {ok:true,json:async()=>[]} as Response;
  return {ok:true,json:async()=>[]} as Response;
 });
 global.fetch=fetch;
 render(<AccountGate><StoreProvider><Shell path="/dashboard" navigate={vi.fn()}><p>Private workspace</p></Shell></StoreProvider></AccountGate>);
 expect(await screen.findByRole('button',{name:'Sign out'})).toBeVisible();
 fireEvent.click(screen.getByRole('button',{name:'Sign out'}));
 await waitFor(()=>expect(sessionStorage.getItem('cartpilot-token')).toBeNull());
 expect(await screen.findByRole('heading',{name:'Welcome back.'})).toBeVisible();
 expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/api/v1/auth/logout'),expect.objectContaining({method:'POST',headers:expect.objectContaining({Authorization:'Bearer opaque-test-token'})}));
});
it('keeps the merchant signed in when session revocation fails',async()=>{
 vi.stubEnv('VITE_REQUIRE_AUTH','true');sessionStorage.setItem('cartpilot-token','opaque-test-token');
 global.fetch=vi.fn(async(input:RequestInfo|URL)=>{
  const path=String(input);
  if(path.includes('/api/v1/auth/me'))return {ok:true,json:async()=>({id:1})} as Response;
  if(path.includes('/api/v1/auth/logout'))throw new TypeError('Network error');
  if(path.includes('/api/v1/health/detailed'))return {ok:true,json:async()=>({status:'ok'})} as Response;
  return {ok:true,json:async()=>[]} as Response;
 });
 render(<AccountGate><StoreProvider><Shell path="/dashboard" navigate={vi.fn()}><p>Private workspace</p></Shell></StoreProvider></AccountGate>);
 fireEvent.click(await screen.findByRole('button',{name:'Sign out'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('Unable to reach CartPilot.');
 expect(sessionStorage.getItem('cartpilot-token')).toBe('opaque-test-token');
 expect(screen.getByText('Private workspace')).toBeVisible();
});
it('shows a visible account entry point without exposing anonymous edit controls',async()=>{
 global.fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>[]});
 render(<StoreProvider><StoreManagement/></StoreProvider>);
 await waitFor(()=>expect(global.fetch).toHaveBeenCalledTimes(2));
 expect(screen.getByText('Manage your store')).toBeInTheDocument();
 expect(screen.getByRole('button',{name:'Sign in / Create account'})).toBeInTheDocument();
 expect(screen.queryByRole('button',{name:'Add product'})).not.toBeInTheDocument();
});

it('requires deliberate confirmation and signs out after account deletion',async()=>{
 vi.stubEnv('VITE_REQUIRE_AUTH','true');sessionStorage.setItem('cartpilot-token','account-token');
 const fetch=vi.fn(async(input:RequestInfo|URL)=>{
  if(String(input).includes('/api/v1/auth/me'))return {ok:true,json:async()=>({id:1})} as Response;
  if(String(input).includes('/api/v1/auth/account'))return {ok:true,json:async()=>({deleted:true})} as Response;
  return {ok:true,json:async()=>[]} as Response;
 });global.fetch=fetch;
 render(<AccountGate><AccountSettings/></AccountGate>);
 expect(await screen.findByRole('heading',{name:'Account settings'})).toBeVisible();
 fireEvent.click(screen.getByRole('button',{name:'Delete account'}));
 expect(screen.getByText(/This permanently deletes your store/)).toBeVisible();
 fireEvent.click(screen.getByRole('button',{name:'Permanently delete account'}));
 expect(fetch).toHaveBeenCalledTimes(1);
 fireEvent.change(screen.getByLabelText('Current account password'),{target:{value:'correct horse battery staple'}});
 fireEvent.change(screen.getByLabelText(/Type DELETE to confirm/),{target:{value:'DELETE'}});
 fireEvent.click(screen.getByRole('button',{name:'Permanently delete account'}));
 expect(await screen.findByRole('status')).toHaveTextContent('Your account and merchant workspace have been permanently deleted.');
 expect(sessionStorage.getItem('cartpilot-token')).toBeNull();
 expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/api/v1/auth/account'),expect.objectContaining({method:'DELETE',headers:expect.objectContaining({Authorization:'Bearer account-token'})}));
});

it('keeps the account active when deletion is rejected',async()=>{
 vi.stubEnv('VITE_REQUIRE_AUTH','true');sessionStorage.setItem('cartpilot-token','account-token');
 global.fetch=vi.fn(async(input:RequestInfo|URL)=>{
  if(String(input).includes('/api/v1/auth/me'))return {ok:true,json:async()=>({id:1})} as Response;
  if(String(input).includes('/api/v1/auth/account'))return {ok:false,status:403,json:async()=>({detail:'Deletion unavailable.'})} as Response;
  return {ok:true,json:async()=>[]} as Response;
 });
 render(<AccountGate><AccountSettings/></AccountGate>);
 fireEvent.click(await screen.findByRole('button',{name:'Delete account'}));
 fireEvent.change(screen.getByLabelText('Current account password'),{target:{value:'correct horse battery staple'}});
 fireEvent.change(screen.getByLabelText(/Type DELETE to confirm/),{target:{value:'DELETE'}});
 fireEvent.click(screen.getByRole('button',{name:'Permanently delete account'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('This request is not permitted for the selected merchant or deployment.');
 expect(sessionStorage.getItem('cartpilot-token')).toBe('account-token');
 expect(screen.getByRole('heading',{name:'Account settings'})).toBeVisible();
});

it('shows the sign-in form immediately even when the status API hangs',()=>{
 vi.stubEnv('PROD',true);
 global.fetch=vi.fn().mockImplementation(()=>new Promise(()=>{}));
 render(<AccountGate><p>Private workspace</p></AccountGate>);
 expect(screen.getByRole('heading',{name:'Welcome back.'})).toBeVisible();
 expect(screen.getByLabelText('Email')).toBeVisible();
 expect(screen.queryByText('Checking account access…')).not.toBeInTheDocument();
 expect(global.fetch).not.toHaveBeenCalled();
 expect(screen.queryByText('Private workspace')).not.toBeInTheDocument();
});

it('recovers a saved session after a transient backend failure',async()=>{
 vi.stubEnv('VITE_REQUIRE_AUTH','true');sessionStorage.setItem('cartpilot-token','saved-token');
 global.fetch=vi.fn().mockRejectedValueOnce(new TypeError('Network error')).mockResolvedValueOnce({ok:true,json:async()=>({id:1})});
 render(<AccountGate><p>Private workspace</p></AccountGate>);
 expect(await screen.findByText('Private workspace')).toBeVisible();
 expect(sessionStorage.getItem('cartpilot-token')).toBe('saved-token');
 expect(global.fetch).toHaveBeenCalledTimes(2);
});
it('bounds retries, preserves the session and allows manual recovery',async()=>{
 vi.stubEnv('VITE_REQUIRE_AUTH','true');sessionStorage.setItem('cartpilot-token','saved-token');
 const fetch=vi.fn().mockResolvedValue({ok:false,status:503});global.fetch=fetch;
 render(<AccountGate><p>Private workspace</p></AccountGate>);
 expect(await screen.findByRole('button',{name:'Retry connection'})).toBeEnabled();
 expect(fetch).toHaveBeenCalledTimes(3);
 expect(sessionStorage.getItem('cartpilot-token')).toBe('saved-token');
 expect(screen.queryByText('Private workspace')).not.toBeInTheDocument();
 fetch.mockResolvedValue({ok:true,json:async()=>({id:1})});
 fireEvent.click(screen.getByRole('button',{name:'Retry connection'}));
 expect(await screen.findByText('Private workspace')).toBeVisible();
 expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
it('rejects an expired session without retrying invalid credentials',async()=>{
 vi.stubEnv('VITE_REQUIRE_AUTH','true');sessionStorage.setItem('cartpilot-token','expired-token');
 global.fetch=vi.fn().mockResolvedValue({ok:false,status:401});
 render(<AccountGate><p>Private workspace</p></AccountGate>);
 await waitFor(()=>expect(sessionStorage.getItem('cartpilot-token')).toBeNull());
 expect(global.fetch).toHaveBeenCalledTimes(1);
 expect(screen.queryByText('Private workspace')).not.toBeInTheDocument();
 expect(screen.getByRole('button',{name:'Sign in'})).toBeEnabled();
});
it('unlocks sign in after failure so the merchant can retry',async()=>{
 vi.stubEnv('VITE_REQUIRE_AUTH','true');
 global.fetch=vi.fn().mockRejectedValueOnce(new TypeError('Network error')).mockResolvedValueOnce({ok:true,json:async()=>({token:'new-token'})});
 render(<AccountGate><p>Private workspace</p></AccountGate>);
 fireEvent.change(screen.getByLabelText('Email'),{target:{value:'owner@example.test'}});
 fireEvent.change(screen.getByLabelText('Password'),{target:{value:'correct horse battery staple'}});
 fireEvent.click(screen.getByRole('button',{name:'Sign in'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('Unable to reach');
 expect(screen.getByRole('button',{name:'Sign in'})).toBeEnabled();
 fireEvent.click(screen.getByRole('button',{name:'Sign in'}));
 expect(await screen.findByText('Private workspace')).toBeVisible();
 expect(global.fetch).toHaveBeenCalledTimes(2);
});

it('recovers a login email and returns to sign in without creating a session',async()=>{
 vi.stubEnv('VITE_REQUIRE_AUTH','true');
 global.fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({message:'Login email updated. Sign in with the new email.'})});
 render(<AccountGate><p>Private workspace</p></AccountGate>);
 fireEvent.click(screen.getByRole('button',{name:'Forgot your login email?'}));
 expect(screen.getByLabelText('Store name')).toHaveAccessibleDescription('Enter the exact store name used when you created your account.');
 fireEvent.change(screen.getByLabelText('Store name'),{target:{value:'My Store'}});
 fireEvent.change(screen.getByLabelText('New email you can access'),{target:{value:'new@example.test'}});
 fireEvent.change(screen.getByLabelText('Account password'),{target:{value:'correct horse battery staple'}});
 fireEvent.click(screen.getByRole('button',{name:'Update login email'}));
 expect(await screen.findByRole('status')).toHaveTextContent('Login email updated.');
 expect(screen.getByRole('heading',{name:'Welcome back.'})).toBeVisible();
 expect(sessionStorage.getItem('cartpilot-token')).toBeNull();
 expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('/auth/recover-email'),expect.objectContaining({body:JSON.stringify({store_name:'My Store',password:'correct horse battery staple',new_email:'new@example.test'})}));
});

it.each([[401,'Store name or password could not be verified.'],[429,'Too many requests. Please wait before trying again.']])('shows a safe recovery error for HTTP %s and permits deliberate retry',async(status,message)=>{
 vi.stubEnv('VITE_REQUIRE_AUTH','true');
 global.fetch=vi.fn().mockResolvedValue({ok:false,status,json:async()=>({detail:'private-provider-error'})});
 render(<AccountGate><p>Private workspace</p></AccountGate>);
 fireEvent.click(screen.getByRole('button',{name:'Forgot your login email?'}));
 fireEvent.change(screen.getByLabelText('Store name'),{target:{value:'My Store'}});
 fireEvent.change(screen.getByLabelText('New email you can access'),{target:{value:'new@example.test'}});
 fireEvent.change(screen.getByLabelText('Account password'),{target:{value:'incorrect long password'}});
 fireEvent.click(screen.getByRole('button',{name:'Update login email'}));
 expect(await screen.findByRole('alert')).toHaveTextContent(String(message));
 expect(screen.getByRole('button',{name:'Update login email'})).toBeEnabled();
 expect(global.fetch).toHaveBeenCalledTimes(1);
});
