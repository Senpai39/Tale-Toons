import { useState, useEffect } from 'react';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { Plus, Settings, Edit, Trash2 } from 'lucide-react';
import { useDatabase } from '../contexts/DatabaseContext';
import { useAuth } from '../contexts/AuthContext';
import { AddChildModalCustom } from './AddChildModalCustom';
import { EditChildModalCustom } from './EditChildModalCustom';
import { FilterSettingsModalCustom } from './FilterSettingsModalCustom';
import { toast } from 'sonner';

export function ChildManagementPanel() {
    const [children, setChildren] = useState<any[]>([]);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
    const [selectedChild, setSelectedChild] = useState<any>(null);
    const { user } = useAuth();
    const { getChildProfiles, deleteChildProfile } = useDatabase();

    const loadChildren = async () => {
        if (user) {
            const profiles = await getChildProfiles(user.id);
            setChildren(profiles);
        }
    };

    useEffect(() => {
        loadChildren();
    }, [user]);

    const handleDelete = async (childId: string) => {
        if (confirm('Are you sure you want to delete this profile? This action cannot be undone.')) {
            const success = await deleteChildProfile(childId);
            if (success) {
                toast.success('Profile deleted successfully');
                loadChildren();
            } else {
                toast.error('Failed to delete profile');
            }
        }
    };

    const openFilters = (child: any) => {
        setSelectedChild(child);
        setIsFilterModalOpen(true);
    };

    const openEdit = (child: any) => {
        setSelectedChild(child);
        setIsEditModalOpen(true);
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h2 className="text-2xl font-bold text-gray-800">Child Profiles</h2>
                <Button 
                    onClick={() => {
                        console.log('Add New Child button clicked');
                        setIsAddModalOpen(true);
                    }} 
                    variant={undefined}
                    className="!bg-purple-100 hover:!bg-purple-200 !text-purple-700 border-0 shadow-lg px-6 py-2 rounded-full font-semibold"
                    style={{ backgroundColor: '#f3e8ff', color: '#6b21a8' }}
                >
                    <Plus className="mr-2 h-4 w-4" /> Add New Child
                </Button>
            </div>

            <Card className="shadow-md border-none">
                <CardContent className="p-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Age</TableHead>
                                <TableHead>Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {children.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={3} className="text-center py-8 text-gray-500">
                                        No child profiles found. Add one to get started!
                                    </TableCell>
                                </TableRow>
                            ) : (
                                children.map((child) => (
                                    <TableRow key={child.id}>
                                        <TableCell className="font-medium flex items-center">
                                            <span className="text-2xl mr-2">{child.avatar}</span>
                                            {child.name}
                                        </TableCell>
                                        <TableCell>{child.age} years</TableCell>
                                        <TableCell>
                                            <div className="flex space-x-2">
                                                <Button variant="outline" size="sm" onClick={() => openFilters(child)}>
                                                    <Settings className="h-4 w-4 mr-1" /> Manage Filters
                                                </Button>
                                                <Button variant="outline" size="sm" onClick={() => openEdit(child)}>
                                                    <Edit className="h-4 w-4 mr-1" /> Edit
                                                </Button>
                                                <Button variant="destructive" size="sm" onClick={() => handleDelete(child.id)}>
                                                    <Trash2 className="h-4 w-4 mr-1" /> Delete
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <AddChildModalCustom
                isOpen={isAddModalOpen}
                onClose={() => {
                    console.log('Closing AddChildModal');
                    setIsAddModalOpen(false);
                }}
                onChildAdded={() => {
                    console.log('Child added, refreshing list...');
                    loadChildren();
                }}
            />

            {selectedChild && (
                <>
                    <EditChildModalCustom
                        isOpen={isEditModalOpen}
                        onClose={() => {
                            console.log('Closing EditChildModal');
                            setIsEditModalOpen(false);
                            setSelectedChild(null);
                        }}
                        onChildUpdated={() => {
                            console.log('Child updated, refreshing list...');
                            loadChildren();
                        }}
                        child={selectedChild}
                    />
                    <FilterSettingsModalCustom
                        isOpen={isFilterModalOpen}
                        onClose={() => {
                            console.log('Closing FilterSettingsModal');
                            setIsFilterModalOpen(false);
                            setSelectedChild(null);
                        }}
                        childId={selectedChild.id}
                        childName={selectedChild.name}
                    />
                </>
            )}
        </div>
    );
}
