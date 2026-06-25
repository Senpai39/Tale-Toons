import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Database, RefreshCw, Trash2 } from 'lucide-react';

export const DatabaseDebug: React.FC = () => {
  const [dbData, setDbData] = useState<any>(null);

  const loadDatabase = () => {
    const dbString = localStorage.getItem('taletones_database');
    console.log('Raw database string:', dbString);
    
    if (dbString) {
      try {
        const parsed = JSON.parse(dbString);
        console.log('Parsed database:', parsed);
        setDbData(parsed);
      } catch (error) {
        console.error('Error parsing database:', error);
        setDbData({ error: 'Failed to parse database' });
      }
    } else {
      console.log('No database found in localStorage');
      setDbData(null);
    }
  };

  const clearDatabase = () => {
    if (confirm('Are you sure you want to clear all database data?')) {
      localStorage.removeItem('taletones_database');
      localStorage.removeItem('taletones_user');
      setDbData(null);
      window.location.reload();
    }
  };

  useEffect(() => {
    loadDatabase();
  }, []);

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-md">
      <Card className="shadow-2xl border-2 border-cyan-500 bg-white/95 backdrop-blur">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Database className="w-4 h-4" />
              Database Debug
            </span>
            <div className="flex gap-2">
              <Button 
                size="sm" 
                variant="outline" 
                onClick={loadDatabase}
                className="h-7 px-2"
              >
                <RefreshCw className="w-3 h-3" />
              </Button>
              <Button 
                size="sm" 
                variant="destructive" 
                onClick={clearDatabase}
                className="h-7 px-2"
              >
                <Trash2 className="w-3 h-3" />
              </Button>
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs space-y-2">
          {dbData ? (
            <>
              <div className="bg-cyan-50 p-2 rounded border border-cyan-200">
                <strong>Users:</strong> {dbData.users?.length || 0}
                {dbData.users && dbData.users.length > 0 && (
                  <div className="mt-1 pl-2 space-y-1">
                    {dbData.users.map((user: any, idx: number) => (
                      <div key={idx} className="text-xs space-y-0.5">
                        <div>• {user.email} ({user.name})</div>
                        <div className="text-[10px] text-gray-500 pl-2 font-mono">
                          ID: {user.id}<br/>
                          Password Hash: {user.password}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              
              <div className="bg-green-50 p-2 rounded border border-green-200">
                <strong>Stories:</strong> {dbData.stories?.length || 0}
              </div>
              
              <div className="bg-purple-50 p-2 rounded border border-purple-200">
                <strong>Child Profiles:</strong> {dbData.childProfiles?.length || 0}
              </div>
              
              <div className="bg-orange-50 p-2 rounded border border-orange-200">
                <strong>Learning Progress:</strong> {dbData.learningProgress?.length || 0}
              </div>

              <details className="mt-2">
                <summary className="cursor-pointer text-cyan-600 hover:text-cyan-700">
                  View Raw Data
                </summary>
                <pre className="mt-2 p-2 bg-gray-50 rounded text-xs overflow-auto max-h-40">
                  {JSON.stringify(dbData, null, 2)}
                </pre>
              </details>
            </>
          ) : (
            <div className="text-gray-500 text-center py-2">
              No database found
            </div>
          )}

          <div className="pt-2 border-t">
            <div className="text-xs text-gray-500">
              Current User: {localStorage.getItem('taletones_user') ? 
                JSON.parse(localStorage.getItem('taletones_user')!).email : 
                'Not logged in'}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};