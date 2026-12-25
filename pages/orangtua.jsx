import React from 'react'; import { Route, Routes } from 'react-router-dom'; import { boot } from './boot.jsx'; import Parent from '../client/src/parent/Parent.jsx';
boot({ roles:['parent'], router:1, view:p => <Routes><Route path="/ortu/*" element={<Parent {...p} />} /></Routes> });
